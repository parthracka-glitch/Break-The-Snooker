import { ReceiptConfig, DEFAULT_RECEIPT_CONFIG } from '../types/receipt.types';
import { getActiveBranchId, loadFromStorage, saveToStorage } from './storage';
import { getBranchById } from '../config/branches';

const RECEIPT_CONFIG_STORAGE_KEY = 'brk_receipt_template_config';
const RECEIPT_CHANNEL_NAME = 'brk_receipt_updates';

let activeChannel: BroadcastChannel | null = null;
let subscriberCount = 0;

function acquireChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return null;
  if (!activeChannel) {
    try {
      activeChannel = new BroadcastChannel(RECEIPT_CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return activeChannel;
}

function releaseChannelIfUnused(): void {
  if (subscriberCount <= 0 && activeChannel) {
    try {
      activeChannel.close();
    } catch {
      // Ignore already-closed channel
    }
    activeChannel = null;
  }
}

export function getReceiptConfig(): ReceiptConfig {
  const branch = getBranchById(getActiveBranchId());
  const branchDefaults: ReceiptConfig = {
    ...DEFAULT_RECEIPT_CONFIG,
    venueName: branch.name,
    addressLine: branch.address,
    contactPhone: branch.phone,
  };
  const loaded = loadFromStorage<Partial<ReceiptConfig>>(
    RECEIPT_CONFIG_STORAGE_KEY,
    branchDefaults
  );
  return { ...branchDefaults, ...loaded };
}

export function saveReceiptConfig(config: ReceiptConfig): void {
  saveToStorage(RECEIPT_CONFIG_STORAGE_KEY, config);
  const ch = acquireChannel();
  if (!ch) return;
  try {
    ch.postMessage({ type: 'RECEIPT_CONFIG_UPDATED', config, branchId: getActiveBranchId() });
  } catch {
    // Ignore error
  } finally {
    releaseChannelIfUnused();
  }
}

export function onReceiptConfigChange(callback: (config: ReceiptConfig) => void): () => void {
  const ch = acquireChannel();
  if (!ch) return () => {};
  subscriberCount += 1;

  const handler = (event: MessageEvent) => {
    if (
      event.data?.type === 'RECEIPT_CONFIG_UPDATED' &&
      event.data.config &&
      (!event.data.branchId || event.data.branchId === getActiveBranchId())
    ) {
      callback(event.data.config);
    }
  };

  ch.addEventListener('message', handler);
  return () => {
    ch.removeEventListener('message', handler);
    subscriberCount = Math.max(0, subscriberCount - 1);
    releaseChannelIfUnused();
  };
}
