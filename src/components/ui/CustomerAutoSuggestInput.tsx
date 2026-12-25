import React, { useState, useRef, useEffect } from 'react';
import { useCustomerLookup, KnownCustomerSummary } from '../../hooks/useCustomerLookup';
import { User, Phone, CheckCircle2, Sparkles, X, ChevronRight } from 'lucide-react';

interface CustomerAutoSuggestInputProps {
  customerName: string;
  setCustomerName: (name: string) => void;
  customerPhone: string;
  setCustomerPhone: (phone: string) => void;
  onCustomerSelected?: (customer: KnownCustomerSummary) => void;
  selectedCustomer?: KnownCustomerSummary | null;
  setSelectedCustomer?: (customer: KnownCustomerSummary | null) => void;
  nameLabel?: string;
  phoneLabel?: string;
  required?: boolean;
  phoneError?: string | null;
  phoneHint?: string;
  phoneMaxLength?: number;
  sanitizePhoneInput?: (raw: string) => string;
}

export const CustomerAutoSuggestInput: React.FC<CustomerAutoSuggestInputProps> = ({
  customerName,
  setCustomerName,
  customerPhone,
  setCustomerPhone,
  onCustomerSelected,
  selectedCustomer,
  setSelectedCustomer,
  nameLabel = 'Customer Name',
  phoneLabel = 'Phone Number',
  required = true,
  phoneError = null,
  phoneHint,
  phoneMaxLength,
  sanitizePhoneInput,
}) => {
  const { searchCustomers, findCustomerByPhone, findCustomerByName } = useCustomerLookup();

  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [matchedPhoneCustomer, setMatchedPhoneCustomer] = useState<KnownCustomerSummary | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const suggestions = customerName.trim() ? searchCustomers(customerName, 5) : [];

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!selectedCustomer && customerPhone.trim().length >= 4) {
      const match = findCustomerByPhone(customerPhone);
      if (match && match.name.toLowerCase() !== customerName.toLowerCase()) {
        setMatchedPhoneCustomer(match);
      } else {
        setMatchedPhoneCustomer(null);
      }
    } else {
      setMatchedPhoneCustomer(null);
    }
  }, [customerPhone, customerName, selectedCustomer, findCustomerByPhone]);

  const handleSelect = (cust: KnownCustomerSummary) => {
    setCustomerName(cust.name);
    setCustomerPhone(cust.phone);
    setSelectedCustomer?.(cust);
    onCustomerSelected?.(cust);
    setIsDropdownOpen(false);
    setHighlightedIndex(-1);
    setMatchedPhoneCustomer(null);
  };

  const handleClear = () => {
    setCustomerName('');
    setCustomerPhone('');
    setSelectedCustomer?.(null);
    setMatchedPhoneCustomer(null);
    setIsDropdownOpen(false);
    setTimeout(() => nameInputRef.current?.focus(), 50);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isDropdownOpen || suggestions.length === 0) {
      if (e.key === 'ArrowDown' && suggestions.length > 0) {
        setIsDropdownOpen(true);
        setHighlightedIndex(0);
        e.preventDefault();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : suggestions.length - 1));
    } else if (e.key === 'Enter') {
      if (highlightedIndex >= 0 && highlightedIndex < suggestions.length) {
        e.preventDefault();
        handleSelect(suggestions[highlightedIndex]);
      }
    } else if (e.key === 'Escape') {
      setIsDropdownOpen(false);
      setHighlightedIndex(-1);
    }
  };

  const handleNameBlur = () => {
    setTimeout(() => {
      if (!selectedCustomer && customerName.trim() && !customerPhone.trim()) {
        const exactMatch = findCustomerByName(customerName.trim());
        if (exactMatch) handleSelect(exactMatch);
      }
    }, 200);
  };

  const getTierColor = (tier: string) => {
    switch (tier?.toLowerCase()) {
      case 'platinum':
        return 'bg-[#49769F]/15 text-[#49769F] border-[#49769F]/30';
      case 'gold':
        return 'bg-[#0A4174]/15 text-[#0A4174] border-[#0A4174]/35';
      case 'silver':
        return 'bg-[#567C8E]/15 text-[#2F4157] border-[#567C8E]/30';
      default:
        return 'bg-[#6B7280]/15 text-[#567C8E] border-[#6B7280]/30';
    }
  };

  return (
    <div ref={containerRef} className="space-y-2.5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div className="relative">
          <div className="flex items-center justify-between gap-2 mb-1 min-h-[24px]">
            <label htmlFor="suggest-customer-name" className="font-medium text-xs text-[#001D39] flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-[#0A4174]" aria-hidden="true" /> {nameLabel} {required && '*'}
            </label>
            {selectedCustomer && (
              <button
                type="button"
                onClick={handleClear}
                className="text-[11px] font-medium text-[#0A4174] hover:underline flex items-center gap-1 shrink-0"
              >
                Clear
              </button>
            )}
          </div>

          <div className="relative">
            <input
              id="suggest-customer-name"
              ref={nameInputRef}
              type="text"
              required={required}
              autoComplete="off"
              value={customerName}
              onChange={(e) => {
                setCustomerName(e.target.value);
                if (selectedCustomer && selectedCustomer.name !== e.target.value) {
                  setSelectedCustomer?.(null);
                }
                setIsDropdownOpen(true);
                setHighlightedIndex(-1);
              }}
              onFocus={() => {
                if (suggestions.length > 0) setIsDropdownOpen(true);
              }}
              onBlur={handleNameBlur}
              onKeyDown={handleKeyDown}
              placeholder={required ? 'Start typing customer name...' : 'Walk-in Guest (optional)'}
              className={`w-full min-h-[42px] px-3 pr-9 rounded-[10px] bg-[#F3F6F9] border text-[16px] md:text-[13px] text-[#001D39] placeholder-[#567C8E] focus:outline-none focus:border-[#0A4174] focus:shadow-[0px_0px_0px_3px_rgba(224,122,47,0.22)] transition-all ${
                selectedCustomer ? 'border-[#16A34A]/60 bg-[#0A4174]/15' : 'border-[#E3ECF2]'
              }`}
            />

            {selectedCustomer && (
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#15803D]" title="Existing customer verified">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              </span>
            )}

            {isDropdownOpen && suggestions.length > 0 && (
              <div className="absolute top-full mt-1.5 left-0 right-0 z-[60] bg-[#FFFFFF] border border-[#C7D9E5] rounded-[10px] shadow-tcn-overlay overflow-hidden divide-y divide-[#E3ECF2]">
                <div className="px-3 py-1.5 bg-[#E3ECF2] text-[11px] font-semibold text-[#567C8E] flex items-center justify-between">
                  <span>Matches ({suggestions.length})</span>
                  <span className="font-normal">Enter to select</span>
                </div>

                <div className="max-h-[220px] overflow-y-auto">
                  {suggestions.map((cust, idx) => {
                    const isHighlighted = idx === highlightedIndex;
                    return (
                      <button
                        key={cust.id || `${cust.phone}_${idx}`}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleSelect(cust);
                        }}
                        onMouseEnter={() => setHighlightedIndex(idx)}
                        className={`w-full min-h-[48px] px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          isHighlighted ? 'bg-[#F3F6F9]' : 'hover:bg-[#F3F6F9]/70'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-[#0A4174] border border-[#16A34A]/30 text-[#FFFFFF] text-[11px] font-bold flex items-center justify-center shrink-0">
                            {cust.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-[13px] text-[#001D39] truncate flex items-center gap-1.5">
                              {cust.name}
                              {cust.isCrmMember && <Sparkles className="w-3 h-3 text-[#0A4174] shrink-0" aria-hidden="true" />}
                            </div>
                            <div className="text-[11px] text-[#567C8E] font-mono tabular-nums flex items-center gap-1">
                              <Phone className="w-3 h-3" aria-hidden="true" /> {cust.phone || 'No phone'}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span className={`inline-block text-[10px] px-1.5 py-0.5 rounded-[5px] font-semibold uppercase border ${getTierColor(cust.tier)}`}>
                            {cust.tier}
                          </span>
                          <div className="text-[11px] text-[#567C8E] mt-0.5 tabular-nums">
                            {cust.totalVisits} {cust.totalVisits === 1 ? 'visit' : 'visits'}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="suggest-customer-phone" className="font-medium text-xs text-[#001D39] mb-1 min-h-[24px] flex items-center gap-1.5">
            <Phone className="w-3.5 h-3.5 text-[#0A4174]" aria-hidden="true" /> {phoneLabel} {required && '*'}
          </label>
          <input
            id="suggest-customer-phone"
            type="tel"
            inputMode="tel"
            required={required}
            autoComplete="off"
            maxLength={phoneMaxLength}
            aria-invalid={Boolean(phoneError)}
            aria-describedby={
              phoneError
                ? 'suggest-customer-phone-error'
                : phoneHint
                ? 'suggest-customer-phone-hint'
                : undefined
            }
            value={customerPhone}
            onChange={(e) => {
              const raw = e.target.value;
              setCustomerPhone(sanitizePhoneInput ? sanitizePhoneInput(raw) : raw);
            }}
            placeholder={required ? '10-digit mobile number' : '10-digit mobile (optional)'}
            className={`w-full min-h-[42px] px-3 rounded-[10px] bg-[#F3F6F9] border text-[16px] md:text-[13px] text-[#001D39] font-mono tabular-nums placeholder-[#567C8E] focus:outline-none focus:border-[#0A4174] focus:shadow-[0px_0px_0px_3px_rgba(224,122,47,0.22)] transition-all ${
              phoneError
                ? 'border-[#DC2626]/65 focus:border-[#DC2626] focus:shadow-[0px_0px_0px_3px_rgba(239,68,68,0.18)]'
                : selectedCustomer
                ? 'border-[#16A34A]/60 bg-[#0A4174]/15'
                : 'border-[#E3ECF2]'
            }`}
          />
          {phoneError ? (
            <p id="suggest-customer-phone-error" role="alert" className="text-[11px] text-[#B91C1C] mt-1">
              {phoneError}
            </p>
          ) : phoneHint ? (
            <p id="suggest-customer-phone-hint" className="text-[10px] text-[#567C8E] mt-1">
              {phoneHint}
            </p>
          ) : null}
        </div>
      </div>

      {selectedCustomer && (
        <div className="bg-[#0A4174]/20 border border-[#16A34A]/30 rounded-[8px] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
            <span className="font-semibold text-[#15803D]">Member:</span>
            <span className="font-semibold text-[#001D39]">{selectedCustomer.name}</span>
            <span className="text-[#567C8E] font-mono tabular-nums">({selectedCustomer.phone})</span>
            <span className={`text-[10px] px-2 py-0.5 rounded-[5px] font-semibold uppercase border ${getTierColor(selectedCustomer.tier)}`}>
              {selectedCustomer.tier} · {selectedCustomer.totalVisits} visits
            </span>
          </div>
          <button
            type="button"
            onClick={handleClear}
            className="px-2 py-1 text-[11px] font-medium text-[#567C8E] hover:text-[#B91C1C] rounded-[6px] flex items-center gap-1 transition-colors"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" /> Remove
          </button>
        </div>
      )}

      {!selectedCustomer && matchedPhoneCustomer && (
        <div className="bg-[#0A4174]/12 border border-[#0A4174]/35 rounded-[8px] p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#0A4174] shrink-0" aria-hidden="true" />
            <span className="text-[#001D39]">
              Returning player: <strong className="font-semibold">{matchedPhoneCustomer.name}</strong> ({matchedPhoneCustomer.totalVisits} visits)
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleSelect(matchedPhoneCustomer)}
            className="px-3 py-1.5 bg-[#0A4174] hover:bg-[#001D39] text-[#FFFFFF] rounded-[6px] text-[11px] font-semibold transition-colors flex items-center gap-1"
          >
            Auto-fill <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
};
