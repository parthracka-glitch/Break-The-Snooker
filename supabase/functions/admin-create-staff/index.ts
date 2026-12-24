import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const VALID_BRANCHES = new Set(['katraj', 'gangadham', 'camp']);

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') || '';

    // Verify requesting caller has a valid Supabase Auth JWT
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return json({ error: 'Missing authorization header' }, 401);
    }

    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user: callerUser }, error: callerError } = await callerClient.auth.getUser();
    if (callerError || !callerUser) {
      return json({ error: 'Invalid user token' }, 401);
    }

    // Verify caller role, active status, and assigned branch_id in profiles
    const adminClient = createClient(supabaseUrl, supabaseServiceKey);
    const { data: callerProfile, error: profileErr } = await adminClient
      .from('profiles')
      .select('id, role, branch_id, active')
      .eq('id', callerUser.id)
      .single();

    if (profileErr || !callerProfile || callerProfile.active === false) {
      return json({ error: 'Active administrator profile required' }, 403);
    }

    const isSuperAdmin = callerProfile.role === 'super_admin';
    const isBranchAdmin = callerProfile.role === 'branch_admin' || callerProfile.role === 'admin';
    if (!isSuperAdmin && !isBranchAdmin) {
      return json({ error: 'Admin role required' }, 403);
    }

    const body = await req.json();
    const { action, username, name, pin, userId, active, branchId: requestedBranchId } = body;

    if (action === 'create') {
      if (!username || !pin || !/^\d{4,6}$/.test(String(pin).trim())) {
        return json({ error: 'Username and 4–6 digit numeric PIN are required' }, 400);
      }

      // Enforce strict branch scoping: Branch Admin may ONLY create staff in their own branch
      let targetBranchId = '';
      if (isSuperAdmin) {
        if (!requestedBranchId || !VALID_BRANCHES.has(String(requestedBranchId))) {
          return json({ error: 'Valid branchId (katraj, gangadham, or camp) is required' }, 400);
        }
        targetBranchId = String(requestedBranchId);
      } else {
        if (!callerProfile.branch_id) {
          return json({ error: 'Caller is not bound to a branch' }, 403);
        }
        if (requestedBranchId && String(requestedBranchId) !== String(callerProfile.branch_id)) {
          return json({ error: 'Forbidden: cross-branch staff creation denied' }, 403);
        }
        targetBranchId = String(callerProfile.branch_id);
      }

      const cleanUsername = String(username).toLowerCase().trim();
      const email = `${cleanUsername}@breakcafe.local`;
      const { data: newUser, error: createError } = await adminClient.auth.admin.createUser({
        email,
        password: String(pin).trim(),
        email_confirm: true,
        user_metadata: { name: name || cleanUsername, username: cleanUsername, role: 'staff' },
        app_metadata: { role: 'staff', branch_id: targetBranchId },
      });

      if (createError) throw createError;

      const { data: profile, error: profError } = await adminClient
        .from('profiles')
        .insert({
          id: newUser.user.id,
          branch_id: targetBranchId,
          role: 'staff',
          name: name || cleanUsername,
          username: cleanUsername,
          email,
          active: true,
        })
        .select('id, branch_id, role, name, username, active')
        .single();

      if (profError) throw profError;

      return json({ success: true, profile });
    }

    if (action === 'reset_pin' || action === 'toggle_active') {
      if (!userId) {
        return json({ error: 'userId is required' }, 400);
      }

      // Ownership check: verify target profile exists and belongs to caller's branch
      const { data: targetProfile, error: targetErr } = await adminClient
        .from('profiles')
        .select('id, role, branch_id')
        .eq('id', userId)
        .maybeSingle();

      if (targetErr || !targetProfile) {
        return json({ error: 'Target account not found' }, 404);
      }

      if (!isSuperAdmin) {
        if (
          targetProfile.role !== 'staff' ||
          String(targetProfile.branch_id) !== String(callerProfile.branch_id)
        ) {
          return json({ error: 'Forbidden: cross-branch or elevated-role modification denied' }, 403);
        }
      }

      if (action === 'reset_pin') {
        if (!pin || !/^\d{4,6}$/.test(String(pin).trim())) {
          return json({ error: 'userId and 4–6 digit numeric PIN required' }, 400);
        }
        const { error: resetError } = await adminClient.auth.admin.updateUserById(userId, {
          password: String(pin).trim(),
        });
        if (resetError) throw resetError;
        return json({ success: true });
      }

      if (active === undefined) {
        return json({ error: 'active boolean required' }, 400);
      }
      const { error: updateError } = await adminClient
        .from('profiles')
        .update({ active: Boolean(active) })
        .eq('id', userId);
      if (updateError) throw updateError;
      return json({ success: true, active: Boolean(active) });
    }

    return json({ error: 'Invalid action' }, 400);
  } catch (error: unknown) {
    return json({ error: (error as Error).message || 'Server error' }, 500);
  }
});
