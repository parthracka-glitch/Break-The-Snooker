import React from 'react';
import { Search, X } from 'lucide-react';

interface SearchInputProps {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

export const SearchInput: React.FC<SearchInputProps> = ({
  value,
  onChange,
  placeholder = 'Search',
  ariaLabel,
  className = '',
}) => {
  return (
    <div className={`relative flex items-center min-h-[42px] ${className}`}>
      <Search className="absolute left-3 w-4 h-4 text-[#819189] pointer-events-none" aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder}
        className="w-full min-h-[42px] bg-[#1D2421] border border-[#26302C] hover:border-[#33413B] focus:border-[#E07A2F] rounded-[10px] pl-9 pr-10 text-[16px] md:text-[13px] text-[#F1F5F3] placeholder-[#819189] focus:outline-none focus:shadow-[0px_0px_0px_3px_rgba(224,122,47,0.22)] transition-colors duration-150"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          className="absolute right-0 min-w-[40px] min-h-[40px] flex items-center justify-center text-[#819189] hover:text-[#F1F5F3] rounded-[8px] transition-colors"
          title="Clear search"
          aria-label="Clear search input"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
};
