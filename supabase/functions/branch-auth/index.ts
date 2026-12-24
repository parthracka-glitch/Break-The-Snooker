import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const VALID_BRANCHES = new Set(['katraj', 'gangadham', 'camp']);
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 30_000;
const SESSION_TTL_HOURS = 8;
const PBKDF2_ITERATIONS = 100_000;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-session-token',
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(Math.floor(hex.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function sha256Hex(raw: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  return bytesToHex(new Uint8Array(buf));
}

async function hashPin(pin: string, existingSalt?: string): Promise<{ hash: string; salt: string }> {
  const salt = existingSalt || bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin.trim()),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: hexToBytes(salt), iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    key,
    256
  );
  return { hash: `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToHex(new Uint8Array(bits))}`, salt };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!supabaseUrl || !serviceKey) {
    return json({ error: 'Server auth environment not configured' }, 500);
  }

  const db = createClient(supabaseUrl, serviceKey);

  // Centralized session verification helper
  async function requireSession(requiredRole?: 'super_admin' | 'branch_admin', requestedBranchId?: string) {
    const rawToken = req.headers.get('x-session-token') || '';
    if (!rawToken) return { error: 'Authentication required', status: 401 as const };
    const tokenHash = await sha256Hex(rawToken);
    const { data: session } = await db
      .from('auth_sessions')
      .select('id, account_id, role, branch_id, expires_at, revoked_at')
      .eq('token_hash', tokenHash)
      .maybeSingle();

    if (!session || session.revoked_at || new Date(session.expires_at).getTime() <= Date.now()) {
      return { error: 'Session expired or invalid', status: 401 as const };
    }

    const { data: account } = await db
      .from('admin_accounts')
      .select('id, username, display_name, role, branch_id, active')
      .eq('id', session.account_id)
      .maybeSingle();

    if (!account || !account.active) {
      return { error: 'Account deactivated', status: 403 as const };
    }

    if (requiredRole === 'super_admin' && account.role !== 'super_admin') {
      return { error: 'Super Admin permission required', status: 403 as const };
    }
    if (requiredRole === 'branch_admin' && !['super_admin', 'branch_admin'].includes(account.role)) {
      return { error: 'Admin permission required', status: 403 as const };
    }
    if (requestedBranchId && account.role !== 'super_admin' && account.branch_id !== requestedBranchId) {
      return { error: 'Forbidden: cross-branch access denied', status: 403 as const };
    }

    return { session, account };
  }

  async function logAudit(
    action: string,
    actor: { id: string; display_name: string; role: string },
    branchId: string,
    targetType: string,
    targetId: string | null,
    summary: string,
    metadata?: Record<string, unknown>
  ) {
    await db.from('audit_logs').insert({
      action,
      actor_id: actor.id,
      actor_name: actor.display_name,
      actor_role: actor.role,
      branch_id: branchId,
      target_type: targetType,
      target_id: targetId,
      summary,
      metadata: metadata || null,
    });
  }

  try {
    const body = await req.json();
    const { action } = body;

    // 1. LOGIN WITH HASHED PIN + RATE LIMITING + LOCKOUT
    if (action === 'login') {
      const pin = String(body.pin || '').trim();
      const expectedRole = String(body.expectedRole || '').trim();
      const branchId = body.branchId ? String(body.branchId).trim() : null;

      if (!/^\d{4,6}$/.test(pin)) {
        return json({ error: 'Enter a valid numeric PIN (4–6 digits).' }, 400);
      }

      let query = db.from('admin_accounts').select('*').eq('active', true);
      if (expectedRole === 'super_admin') query = query.eq('role', 'super_admin');
      if (expectedRole === 'branch_admin' || expectedRole === 'admin') {
        query = query.eq('role', 'branch_admin');
        if (branchId && VALID_BRANCHES.has(branchId)) query = query.eq('branch_id', branchId);
      }
      if (expectedRole === 'staff') {
        query = query.eq('role', 'staff');
        if (branchId && VALID_BRANCHES.has(branchId)) query = query.eq('branch_id', branchId);
      }

      const { data: candidates } = await query;
      if (!candidates || candidates.length === 0) {
        return json({ error: 'Invalid PIN or account unavailable.' }, 401);
      }

      // Check lockout across candidate accounts
      const nowMs = Date.now();
      for (const acc of candidates) {
        if (acc.locked_until && new Date(acc.locked_until).getTime() > nowMs) {
          const secs = Math.ceil((new Date(acc.locked_until).getTime() - nowMs) / 1000);
          return json({ error: `Account temporarily locked. Try again in ${secs}s.` }, 429);
        }
      }

      let matched = null;
      for (const acc of candidates) {
        const computed = await hashPin(pin, acc.pin_salt);
        if (timingSafeEqual(computed.hash, acc.pin_hash)) {
          matched = acc;
          break;
        }
      }

      if (!matched) {
        // Only increment account lockout when targeting a single unambiguous candidate
        // (avoids DoS-locking every staff account in a branch from one mistyped PIN)
        if (candidates.length === 1) {
          const acc = candidates[0];
          const nextAttempts = (acc.failed_attempts || 0) + 1;
          const lockedUntil =
            nextAttempts >= MAX_ATTEMPTS ? new Date(nowMs + LOCKOUT_MS).toISOString() : null;
          await db
            .from('admin_accounts')
            .update({ failed_attempts: nextAttempts, locked_until: lockedUntil })
            .eq('id', acc.id);
        }
        await logAudit(
          'auth_login_failed',
          { id: 'anonymous', display_name: 'Anonymous', role: expectedRole || 'unknown' },
          branchId || 'all',
          'auth',
          null,
          'Failed PIN login attempt'
        );
        return json({ error: 'Incorrect PIN.' }, 401);
      }

      // Issue opaque expiring session token (only hash stored in DB)
      const rawToken = bytesToHex(crypto.getRandomValues(new Uint8Array(32)));
      const tokenHash = await sha256Hex(rawToken);
      const expiresAt = new Date(nowMs + SESSION_TTL_HOURS * 3600_000).toISOString();

      await db.from('auth_sessions').insert({
        token_hash: tokenHash,
        account_id: matched.id,
        role: matched.role,
        branch_id: matched.branch_id,
        expires_at: expiresAt,
      });
      await db
        .from('admin_accounts')
        .update({ failed_attempts: 0, locked_until: null, last_login_at: new Date().toISOString() })
        .eq('id', matched.id);
      await logAudit('auth_login', matched, matched.branch_id || 'all', 'auth', matched.id, `${matched.display_name} signed in`);

      return json({
        success: true,
        sessionToken: rawToken,
        expiresAt,
        user: {
          id: matched.id,
          username: matched.username,
          name: matched.display_name,
          role: matched.role === 'branch_admin' ? 'admin' : matched.role,
          branchId: matched.role === 'super_admin' ? 'all' : matched.branch_id,
          designation: matched.designation,
          phone: matched.phone,
        },
      });
    }

    // 2. LOGOUT
    if (action === 'logout') {
      const rawToken = req.headers.get('x-session-token') || '';
      if (rawToken) {
        const tokenHash = await sha256Hex(rawToken);
        await db.from('auth_sessions').update({ revoked_at: new Date().toISOString() }).eq('token_hash', tokenHash);
      }
      return json({ success: true });
    }

    // 3. SUPER ADMIN: CREATE / UPDATE BRANCH ADMIN
    if (action === 'upsert_branch_admin') {
      const auth = await requireSession('super_admin');
      if ('error' in auth) return json({ error: auth.error }, auth.status);
      const { branchId, name, username, pin, phone } = body;
      if (!VALID_BRANCHES.has(branchId)) return json({ error: 'Invalid branch ID' }, 400);
      if (!name || !username) {
        return json({ error: 'Name and username are required' }, 400);
      }
      const id = `usr-${branchId}-admin`;
      const { data: existing } = await db
        .from('admin_accounts')
        .select('id, pin_hash, pin_salt')
        .eq('id', id)
        .maybeSingle();

      let pinHash = existing?.pin_hash;
      let pinSalt = existing?.pin_salt;
      if (pin !== undefined && String(pin).trim() !== '') {
        if (!/^\d{4,6}$/.test(String(pin).trim())) {
          return json({ error: 'PIN must be 4–6 numeric digits' }, 400);
        }
        const hashed = await hashPin(String(pin).trim());
        pinHash = hashed.hash;
        pinSalt = hashed.salt;
      } else if (!existing) {
        return json({ error: 'A 4–6 digit PIN is required when creating a new Branch Admin' }, 400);
      }

      const { error: upsertErr } = await db.from('admin_accounts').upsert({
        id,
        username: String(username).toLowerCase().trim(),
        display_name: String(name).trim(),
        role: 'branch_admin',
        branch_id: branchId,
        designation: 'Branch Admin',
        phone: phone || null,
        pin_hash: pinHash,
        pin_salt: pinSalt,
        active: true,
        updated_at: new Date().toISOString(),
      });
      if (upsertErr) return json({ error: upsertErr.message }, 400);
      await logAudit('admin_account_changed', auth.account, branchId, 'admin_account', id, `Updated Branch Admin for ${branchId}`);
      return json({ success: true, id });
    }

    // 4. SUPER ADMIN: RESET BRANCH ADMIN PIN
    if (action === 'reset_admin_pin') {
      const auth = await requireSession('super_admin');
      if ('error' in auth) return json({ error: auth.error }, auth.status);
      const { accountId, newPin } = body;
      if (!accountId || !/^\d{4,6}$/.test(String(newPin || ''))) {
        return json({ error: 'Account ID and 4–6 digit PIN required' }, 400);
      }
      const { hash, salt } = await hashPin(String(newPin));
      const { data: updatedRows, error } = await db
        .from('admin_accounts')
        .update({ pin_hash: hash, pin_salt: salt, failed_attempts: 0, locked_until: null, updated_at: new Date().toISOString() })
        .eq('id', accountId)
        .select('id');
      if (error) return json({ error: error.message }, 400);
      if (!updatedRows || updatedRows.length === 0) {
        return json({ error: 'Account not found' }, 404);
      }
      // Revoke existing sessions for rotated PIN
      await db.from('auth_sessions').update({ revoked_at: new Date().toISOString() }).eq('account_id', accountId);
      await logAudit('pin_reset', auth.account, 'all', 'admin_account', accountId, `Reset PIN for ${accountId}`);
      return json({ success: true });
    }

    // 5. SUPER ADMIN: ATOMIC BRANCH STOCK TRANSFER
    if (action === 'transfer_stock') {
      const auth = await requireSession('super_admin');
      if ('error' in auth) return json({ error: auth.error }, auth.status);
      const { data, error } = await db.rpc('transfer_branch_stock', {
        p_transfer_id: body.transferId,
        p_transfer_ref: body.transferRef,
        p_from_branch: body.fromBranchId,
        p_to_branch: body.toBranchId,
        p_menu_item_id: body.menuItemId,
        p_quantity: Number(body.quantity),
        p_notes: body.notes || null,
        p_actor_id: auth.account.id,
        p_actor_name: auth.account.display_name,
      });
      if (error) return json({ error: error.message }, 400);
      return json({ success: true, result: data });
    }

    // 6. BRANCH-PROTECTED AUDIT LOG READ
    if (action === 'list_audit_logs') {
      const auth = await requireSession('branch_admin', body.branchId);
      if ('error' in auth) return json({ error: auth.error }, auth.status);
      let q = db.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200);
      if (auth.account.role !== 'super_admin') {
        q = q.eq('branch_id', auth.account.branch_id);
      } else if (body.branchId && VALID_BRANCHES.has(body.branchId)) {
        q = q.eq('branch_id', body.branchId);
      }
      const { data, error } = await q;
      if (error) return json({ error: error.message }, 400);
      return json({ success: true, logs: data || [] });
    }

    return json({ error: 'Unknown action' }, 400);
  } catch (err: unknown) {
    return json({ error: (err as Error).message || 'Server error' }, 500);
  }
});
