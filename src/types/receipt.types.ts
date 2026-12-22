/**
 * Receipt & Tax Template Customization Types for BREAK – The Snook Cafe
 */

export interface ReceiptConfig {
  venueName: string;
  tagline: string;
  addressLine: string;
  contactPhone: string;
  footerMessage1: string;
  footerMessage2: string;
  defaultCashierName: string;
  paperWidth: '80mm' | '58mm';
  taxPercent: number; // Configurable GST / Tax % (default 0)
  showCashier: boolean;
  showStartEndTime: boolean;
  showPaymentMode: boolean;
  showCustomerName: boolean;
}

export const DEFAULT_RECEIPT_CONFIG: ReceiptConfig = {
  venueName: 'BREAK – THE SNOOK CAFE',
  tagline: 'Snooker · Pool · Artisanal Café',
  addressLine: 'BREAK Arena Lounge',
  contactPhone: '+91 98220 14820',
  footerMessage1: 'Thank you for playing at BREAK – The Snook Cafe!',
  footerMessage2: 'Book tables online or share feedback with our desk team.',
  defaultCashierName: 'Duty Steward',
  paperWidth: '80mm',
  taxPercent: Number((import.meta as unknown as { env?: Record<string, string> }).env?.VITE_DEFAULT_TAX_PERCENT || 0) || 0,
  showCashier: true,
  showStartEndTime: true,
  showPaymentMode: true,
  showCustomerName: true,
};
