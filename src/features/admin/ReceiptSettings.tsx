/* Brex Design System – Fintech Modern, High-Contrast, Inter Typography */

import React, { useState, useEffect } from 'react';
import { ReceiptConfig, DEFAULT_RECEIPT_CONFIG } from '../../types/receipt.types';
import { getReceiptConfig, saveReceiptConfig } from '../../utils/receiptStorage';
import { printThermalReceipt } from '../../utils/printReceipt';
import { Bill } from '../../types/billing.types';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import {
  Printer,
  RotateCcw,
  Check,
  Sliders,
  Store,
  FileText,
  MapPin,
  User,
  Sparkles,
} from 'lucide-react';

export const ReceiptSettings: React.FC = () => {
  const [config, setConfig] = useState<ReceiptConfig>(() => getReceiptConfig());
  const [isSaved, setIsSaved] = useState(false);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);

  useEffect(() => {
    setConfig(getReceiptConfig());
  }, []);

  const handleChange = <K extends keyof ReceiptConfig>(key: K, value: ReceiptConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
    setIsSaved(false);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveReceiptConfig(config);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2500);
  };

  const handleReset = () => {
    setIsResetConfirmOpen(true);
  };

  const confirmResetReceipt = () => {
    setConfig(DEFAULT_RECEIPT_CONFIG);
    saveReceiptConfig(DEFAULT_RECEIPT_CONFIG);
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 2500);
  };

  // Sample bill for interactive live preview and test print
  const sampleBill: Bill = {
    id: 'sample_bill_001',
    invoiceNumber: 'BRK-2026-1045',
    customerName: 'Rohan Mehta',
    customerPhone: '+91 98220 14820',
    tableName: 'Snooker Table 1',
    sessionStartTime: new Date(Date.now() - 3600000).toISOString(),
    sessionEndTime: new Date().toISOString(),
    tableCharge: 300,
    cafeCharge: 0,
    subtotal: 300,
    discountAmount: 0,
    taxGstAmount: Math.round((300 * (config.taxPercent || 0)) / 100),
    finalTotal: 300 + Math.round((300 * (config.taxPercent || 0)) / 100),
    status: 'settled',
    paymentMethod: 'upi',
    createdAt: new Date(Date.now() - 3600000).toISOString(),
    settledAt: new Date().toISOString(),
    settledByStaff: config.defaultCashierName || 'Duty Steward',
    items: [
      {
        id: 'li_sample_table',
        type: 'table_time',
        title: 'Snooker Table 1 (60 mins)',
        subtitle: 'Time: 06:00 PM - 07:00 PM (60m @ ₹300/hr)',
        quantity: 1,
        unitPrice: 300,
        totalPrice: 300,
      },
    ],
  };

  const handleTestPrint = () => {
    printThermalReceipt(sampleBill, config);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-medium text-[#F1F5F3] flex items-center gap-2">
            <Printer className="w-5 h-5 text-[#4ADE80]" /> Receipt Template Customizer
          </h2>
          <p className="text-xs text-[#9AA8A1] mt-0.5">
            Customize header branding, store details, paper width, and footer notes printed on customer receipts
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={handleReset}
            className="flex items-center gap-1.5"
          >
            <RotateCcw className="w-4 h-4 text-[#9AA8A1]" aria-hidden="true" />
            <span>Reset Defaults</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={handleTestPrint}
            className="flex items-center gap-1.5 bg-[#161B19] hover:bg-[#1D2421] text-[#F1F5F3]"
          >
            <Printer className="w-4 h-4 text-[#4ADE80]" aria-hidden="true" />
            <span>Test Print Receipt</span>
          </Button>
        </div>
      </div>

      {/* Main Grid: Form Editor & Live Thermal Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Editor Form (7 cols) */}
        <form onSubmit={handleSave} className="lg:col-span-7 space-y-5">
          {/* Brand & Store Information */}
          <div className="bg-[#161B19] border border-[#26302C] rounded-[8px] p-5 shadow-[0px_2px_8px_rgba(0,0,0,0.06)] space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F1F5F3] pb-2 border-b border-[#26302C]">
              <Store className="w-4 h-4 text-[#4ADE80]" aria-hidden="true" />
              <span>Store &amp; Brand Header</span>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="rcpt-venue-name" className="block text-xs font-medium text-[#F1F5F3] mb-1">
                  Venue / Business Name
                </label>
                <input
                  id="rcpt-venue-name"
                  type="text"
                  value={config.venueName}
                  onChange={(e) => handleChange('venueName', e.target.value)}
                  placeholder="THE CUE NATION"
                  required
                  className="tcn-input font-semibold uppercase"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="rcpt-tagline" className="block text-xs font-medium text-[#F1F5F3] mb-1">
                    Tagline / Sub-header
                  </label>
                  <input
                    id="rcpt-tagline"
                    type="text"
                    value={config.tagline}
                    onChange={(e) => handleChange('tagline', e.target.value)}
                    placeholder="Billiards · Snooker · Artisanal Café"
                    className="tcn-input"
                  />
                </div>

                <div>
                  <label htmlFor="rcpt-contact-phone" className="block text-xs font-medium text-[#F1F5F3] mb-1">
                    Contact Phone / Hotline
                  </label>
                  <input
                    id="rcpt-contact-phone"
                    type="tel"
                    inputMode="tel"
                    value={config.contactPhone}
                    onChange={(e) => handleChange('contactPhone', e.target.value)}
                    placeholder="+91 98220 14820"
                    className="tcn-input font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="rcpt-address" className="block text-xs font-medium text-[#F1F5F3] mb-1 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#9AA8A1]" aria-hidden="true" />
                  <span>Address &amp; Branch Location</span>
                </label>
                <input
                  id="rcpt-address"
                  type="text"
                  value={config.addressLine}
                  onChange={(e) => handleChange('addressLine', e.target.value)}
                  placeholder="FC Road / Senapati Bapat Marg, Pune, MH"
                  className="tcn-input"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="rcpt-default-cashier" className="block text-xs font-medium text-[#F1F5F3] mb-1 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-[#9AA8A1]" aria-hidden="true" />
                    <span>Default Cashier / Steward Label</span>
                  </label>
                  <input
                    id="rcpt-default-cashier"
                    type="text"
                    value={config.defaultCashierName}
                    onChange={(e) => handleChange('defaultCashierName', e.target.value)}
                    placeholder="Duty Steward"
                    className="tcn-input"
                  />
                </div>
                <div>
                  <label htmlFor="rcpt-tax-percent" className="block text-xs font-medium text-[#F1F5F3] mb-1">
                    Configured Tax / GST (%)
                  </label>
                  <input
                    id="rcpt-tax-percent"
                    type="number"
                    min={0}
                    max={50}
                    step={0.5}
                    value={config.taxPercent ?? 0}
                    onChange={(e) => handleChange('taxPercent', Math.max(0, Math.min(50, Number(e.target.value) || 0)))}
                    placeholder="0"
                    className="tcn-input font-mono"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Paper Width & Field Toggles */}
          <div className="bg-[#161B19] border border-[#26302C] rounded-[8px] p-5 shadow-[0px_2px_8px_rgba(0,0,0,0.06)] space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F1F5F3] pb-2 border-b border-[#26302C]">
              <Sliders className="w-4 h-4 text-[#4ADE80]" aria-hidden="true" />
              <span>Printer Roll &amp; Layout Configuration</span>
            </div>

            <div className="space-y-4">
              <div>
                <span className="block text-xs font-medium text-[#F1F5F3] mb-1.5">
                  Thermal Paper Width
                </span>
                <div className="grid grid-cols-2 gap-2 bg-[#1D2421] p-1 rounded-[8px] border border-[#26302C]">
                  <button
                    type="button"
                    onClick={() => handleChange('paperWidth', '80mm')}
                    className={`min-h-[44px] px-2 rounded-[6px] text-xs font-medium transition-colors ${
                      config.paperWidth === '80mm'
                        ? 'bg-[#161B19] text-[#4ADE80] font-semibold shadow-[0px_2px_8px_rgba(21,25,30,0.08)]'
                        : 'text-[#9AA8A1] hover:text-[#F1F5F3]'
                    }`}
                  >
                    80mm (Standard POS Roll)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChange('paperWidth', '58mm')}
                    className={`min-h-[44px] px-2 rounded-[6px] text-xs font-medium transition-colors ${
                      config.paperWidth === '58mm'
                        ? 'bg-[#161B19] text-[#4ADE80] font-semibold shadow-[0px_2px_8px_rgba(21,25,30,0.08)]'
                        : 'text-[#9AA8A1] hover:text-[#F1F5F3]'
                    }`}
                  >
                    58mm (Compact Mobile Roll)
                  </button>
                </div>
              </div>

              {/* Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <label
                  htmlFor="rcpt-toggle-time"
                  className={`relative flex items-center gap-3 p-3 min-h-[48px] rounded-[8px] border cursor-pointer transition-colors select-none focus-within:ring-2 focus-within:ring-[#E07A2F]/45 ${
                    config.showStartEndTime
                      ? 'bg-[#E07A2F]/14 border-[#22C55E]/35'
                      : 'bg-[#121615]/80 border-[#26302C] hover:bg-[#1D2421]'
                  }`}
                >
                  <input
                    id="rcpt-toggle-time"
                    type="checkbox"
                    checked={config.showStartEndTime}
                    onChange={(e) => handleChange('showStartEndTime', e.target.checked)}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer m-0"
                  />
                  <span
                    className={`w-5 h-5 rounded-[4px] border flex items-center justify-center shrink-0 ${
                      config.showStartEndTime
                        ? 'bg-[#155D43] border-[#22C55E]/50 text-white'
                        : 'bg-[#161B19] border-[#26302C]'
                    }`}
                    aria-hidden="true"
                  >
                    {config.showStartEndTime && <Check className="w-3.5 h-3.5" />}
                  </span>
                  <div>
                    <div className="text-xs font-semibold text-[#F1F5F3]">Start &amp; End Timings</div>
                    <div className="text-[12px] text-[#9AA8A1]">Print table duration proof times</div>
                  </div>
                </label>

                <label
                  htmlFor="rcpt-toggle-cashier"
                  className={`relative flex items-center gap-3 p-3 min-h-[48px] rounded-[8px] border cursor-pointer transition-colors select-none focus-within:ring-2 focus-within:ring-[#E07A2F]/45 ${
                    config.showCashier
                      ? 'bg-[#E07A2F]/14 border-[#22C55E]/35'
                      : 'bg-[#121615]/80 border-[#26302C] hover:bg-[#1D2421]'
                  }`}
                >
                  <input
                    id="rcpt-toggle-cashier"
                    type="checkbox"
                    checked={config.showCashier}
                    onChange={(e) => handleChange('showCashier', e.target.checked)}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer m-0"
                  />
                  <span
                    className={`w-5 h-5 rounded-[4px] border flex items-center justify-center shrink-0 ${
                      config.showCashier
                        ? 'bg-[#155D43] border-[#22C55E]/50 text-white'
                        : 'bg-[#161B19] border-[#26302C]'
                    }`}
                    aria-hidden="true"
                  >
                    {config.showCashier && <Check className="w-3.5 h-3.5" />}
                  </span>
                  <div>
                    <div className="text-xs font-medium text-[#F1F5F3]">Cashier Name</div>
                    <div className="text-[12px] text-[#9AA8A1]">Display cashier on duty</div>
                  </div>
                </label>

                <label
                  htmlFor="rcpt-toggle-pay"
                  className={`relative flex items-center gap-3 p-3 min-h-[48px] rounded-[8px] border cursor-pointer transition-colors select-none focus-within:ring-2 focus-within:ring-[#E07A2F]/45 ${
                    config.showPaymentMode
                      ? 'bg-[#E07A2F]/14 border-[#22C55E]/35'
                      : 'bg-[#121615]/80 border-[#26302C] hover:bg-[#1D2421]'
                  }`}
                >
                  <input
                    id="rcpt-toggle-pay"
                    type="checkbox"
                    checked={config.showPaymentMode}
                    onChange={(e) => handleChange('showPaymentMode', e.target.checked)}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer m-0"
                  />
                  <span
                    className={`w-5 h-5 rounded-[4px] border flex items-center justify-center shrink-0 ${
                      config.showPaymentMode
                        ? 'bg-[#155D43] border-[#22C55E]/50 text-white'
                        : 'bg-[#161B19] border-[#26302C]'
                    }`}
                    aria-hidden="true"
                  >
                    {config.showPaymentMode && <Check className="w-3.5 h-3.5" />}
                  </span>
                  <div>
                    <div className="text-xs font-medium text-[#F1F5F3]">Payment Mode</div>
                    <div className="text-[12px] text-[#9AA8A1]">Print UPI, Cash, Card method</div>
                  </div>
                </label>

                <label
                  htmlFor="rcpt-toggle-cust"
                  className={`relative flex items-center gap-3 p-3 min-h-[48px] rounded-[8px] border cursor-pointer transition-colors select-none focus-within:ring-2 focus-within:ring-[#E07A2F]/45 ${
                    config.showCustomerName
                      ? 'bg-[#E07A2F]/14 border-[#22C55E]/35'
                      : 'bg-[#121615]/80 border-[#26302C] hover:bg-[#1D2421]'
                  }`}
                >
                  <input
                    id="rcpt-toggle-cust"
                    type="checkbox"
                    checked={config.showCustomerName}
                    onChange={(e) => handleChange('showCustomerName', e.target.checked)}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer m-0"
                  />
                  <span
                    className={`w-5 h-5 rounded-[4px] border flex items-center justify-center shrink-0 ${
                      config.showCustomerName
                        ? 'bg-[#155D43] border-[#22C55E]/50 text-white'
                        : 'bg-[#161B19] border-[#26302C]'
                    }`}
                    aria-hidden="true"
                  >
                    {config.showCustomerName && <Check className="w-3.5 h-3.5" />}
                  </span>
                  <div>
                    <div className="text-xs font-medium text-[#F1F5F3]">Customer Name</div>
                    <div className="text-[12px] text-[#9AA8A1]">Show member/guest name</div>
                  </div>
                </label>
              </div>
            </div>
          </div>

          {/* Footer Messages */}
          <div className="bg-[#161B19] border border-[#26302C] rounded-[8px] p-4 sm:p-5 shadow-[0px_2px_8px_rgba(0,0,0,0.06)] space-y-4">
            <div className="flex items-center gap-2 text-sm font-medium text-[#F1F5F3] pb-2 border-b border-[#26302C]">
              <FileText className="w-4 h-4 text-[#4ADE80]" aria-hidden="true" />
              <span>Receipt Footer &amp; Social Links</span>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="rcpt-footer-1" className="block text-xs font-medium text-[#F1F5F3] mb-1">
                  Primary Footer Greeting
                </label>
                <input
                  id="rcpt-footer-1"
                  type="text"
                  value={config.footerMessage1}
                  onChange={(e) => handleChange('footerMessage1', e.target.value)}
                  placeholder="Visit Again! Keep cueing at TCN"
                  className="tcn-input"
                />
              </div>

              <div>
                <label htmlFor="rcpt-footer-2" className="block text-xs font-medium text-[#F1F5F3] mb-1">
                  Secondary Notice / Tournament Hotline
                </label>
                <input
                  id="rcpt-footer-2"
                  type="text"
                  value={config.footerMessage2}
                  onChange={(e) => handleChange('footerMessage2', e.target.value)}
                  placeholder="For feedback or tournament entries: +91 98220 14820"
                  className="tcn-input"
                />
              </div>
            </div>
          </div>

          {/* Submit Button */}
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button
              type="submit"
              variant="primary"
              size="md"
              className="flex items-center gap-2 px-6"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>Save &amp; Sync Template Across Terminals</span>
            </Button>

            {isSaved && (
              <span className="text-xs font-semibold text-[#4ADE80] flex items-center gap-1.5">
                <Check className="w-4 h-4" aria-hidden="true" />
                Template updated and synced!
              </span>
            )}
          </div>
        </form>

        {/* Live Thermal Receipt Preview (5 cols) */}
        <div className="lg:col-span-5 space-y-3 sticky top-4">
          <div className="flex items-center justify-between text-xs font-semibold text-[#9AA8A1]">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" />
              <span>Live Thermal Print Preview ({config.paperWidth})</span>
            </span>
            <span className="text-[12px] text-[#9AA8A1]">Instant WYSIWYG</span>
          </div>

          {/* The Physical Receipt Container */}
          <div className="bg-[#FFFFFF] border border-[#E2E8E0] rounded-[8px] p-6 font-mono text-xs shadow-[0px_4px_16px_rgba(0,0,0,0.08)] space-y-3.5 max-w-[340px] mx-auto select-none">
            {/* Brand Header */}
            <div className="text-center space-y-1">
              <h2 className="text-sm font-medium text-[#18202C] font-sans tracking-wide uppercase">
                {config.venueName || 'BREAK – THE SNOOK CAFE'}
              </h2>
              {config.tagline && (
                <div className="text-[10px] text-[#555555]">
                  {config.tagline}
                </div>
              )}
              {config.addressLine && (
                <div className="text-[9.5px] text-[#666666]">
                  {config.addressLine}
                </div>
              )}
            </div>

            {/* Dashed Line */}
            <div className="border-b border-dashed border-[#888888]" />

            {/* Meta Section */}
            <div className="space-y-1 text-[10.5px] text-[#222222]">
              <div className="flex justify-between items-baseline">
                <span className="text-[#444444]">Invoice No:</span>
                <span className="font-bold text-[#18202C]">BRK-2026-1045</span>
              </div>
              <div className="flex justify-between items-baseline">
                <span className="text-[#444444]">Date & Time:</span>
                <span>25 Oct, 07:29 pm</span>
              </div>
              {config.showCustomerName && (
                <div className="flex justify-between items-baseline">
                  <span className="text-[#444444]">Customer:</span>
                  <span className="font-bold text-[#18202C]">Rohan Mehta</span>
                </div>
              )}
              <div className="flex justify-between items-baseline">
                <span className="text-[#444444]">Table:</span>
                <span>Pool Table 1</span>
              </div>
              {config.showStartEndTime && (
                <>
                  <div className="flex justify-between items-baseline">
                    <span className="text-[#444444]">Start Time:</span>
                    <span className="font-bold text-[#18202C]">07:27 PM</span>
                  </div>
                  <div className="flex justify-between items-baseline">
                    <span className="text-[#444444]">End Time:</span>
                    <span className="font-bold text-[#18202C]">07:29 PM</span>
                  </div>
                </>
              )}
              {config.showCashier && (
                <div className="flex justify-between items-baseline">
                  <span className="text-[#444444]">Cashier:</span>
                  <span>{config.defaultCashierName || 'Duty Cashier'}</span>
                </div>
              )}
            </div>

            {/* Dashed Line */}
            <div className="border-b border-dashed border-[#888888]" />

            {/* Line Items */}
            <div className="space-y-1.5">
              <div className="flex justify-between font-bold text-[10.5px] text-[#18202C] pb-0.5">
                <span>Description</span>
                <span>Amt (₹)</span>
              </div>
              <div className="text-[10.5px] text-[#18202C] space-y-0.5">
                <div className="flex justify-between items-baseline">
                  <span className="font-medium">Pool Table 1 (1 hr)</span>
                  <span className="font-semibold text-[#18202C]">180</span>
                </div>
                <div className="text-[9.5px] text-[#666666] pl-2 font-mono">
                  Time: 07:27 PM - 07:29 PM (60m billed @ ₹180/hr)
                </div>
              </div>
            </div>

            {/* Dashed Line */}
            <div className="border-b border-dashed border-[#888888]" />

            {/* Totals */}
            <div className="space-y-1 text-[10.5px] text-[#222222]">
              <div className="flex justify-between">
                <span className="text-[#444444]">Subtotal:</span>
                <span className="font-medium">₹ 180</span>
              </div>

              <div className="flex justify-between text-xs font-medium text-[#18202C] pt-1 font-sans items-baseline">
                <span>TOTAL PAID:</span>
                <span className="font-mono font-medium text-[#1B2436] text-sm">₹180</span>
              </div>

              {config.showPaymentMode && (
                <div className="flex justify-between text-[9.5px] text-[#555555] pt-0.5">
                  <span>Payment Mode:</span>
                  <span className="uppercase font-semibold text-[#111111]">UPI</span>
                </div>
              )}
            </div>

            {/* Dashed Line */}
            <div className="border-b border-dashed border-[#888888]" />

            {/* Footer */}
            <div className="text-center text-[9.5px] text-[#555555] space-y-0.5 pt-0.5">
              {config.footerMessage1 && <div>{config.footerMessage1}</div>}
              {config.footerMessage2 && (
                <div className="text-[10px] text-[#64748B]">{config.footerMessage2}</div>
              )}
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        isOpen={isResetConfirmOpen}
        onClose={() => setIsResetConfirmOpen(false)}
        onConfirm={confirmResetReceipt}
        title="Reset Receipt Template"
        message="Reset receipt header, timings, and footer lines back to default TCN factory settings?"
        confirmLabel="Reset Template"
        variant="warning"
      />
    </div>
  );
};

export default ReceiptSettings;