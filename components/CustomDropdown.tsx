'use client';

import React, { useState, useEffect } from 'react';
import { ChevronDown, CheckCircle } from 'lucide-react';

export interface DropdownOption {
  value: string;
  label: string;
}

interface CustomDropdownProps {
  options: DropdownOption[];
  value: string;
  onChange: (value: string) => void;
  icon?: React.ReactNode;
  placeholder?: string;
  className?: string;
  size?: 'sm' | 'md';
}

export default function CustomDropdown({ 
  options, 
  value, 
  onChange, 
  icon, 
  placeholder = 'Select option', 
  className = '',
  size = 'md'
}: CustomDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const selectedOption = options.find(o => o.value === value);

  // Click outside to close the dropdown
  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = () => setIsOpen(false);
    window.addEventListener('click', handleOutsideClick);
    return () => window.removeEventListener('click', handleOutsideClick);
  }, [isOpen]);

  const isSmall = size === 'sm';

  return (
    <div className={`relative ${className}`} onClick={(e) => e.stopPropagation()}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full flex items-center justify-between text-text-primary bg-bg-primary/50 border border-border-subtle focus:outline-none focus:border-gold hover:bg-card-bg-hover transition-colors duration-150 cursor-pointer text-left ${
          isSmall 
            ? 'py-1.5 pl-3 pr-8 rounded-lg text-xs' 
            : `py-2.5 ${icon ? 'pl-10' : 'pl-4'} pr-10 rounded-xl text-sm`
        }`}
      >
        <div className="flex items-center gap-2.5 truncate">
          {icon && !isSmall && <div className="absolute left-3.5 top-3.5 text-text-muted">{icon}</div>}
          <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
        </div>
        <ChevronDown 
          className={`text-text-muted transition-transform duration-200 flex-shrink-0 ${
            isSmall ? 'w-3.5 h-3.5 absolute right-2.5 top-2' : 'w-4 h-4 absolute right-3.5 top-3.5'
          } ${isOpen ? 'rotate-180' : ''}`} 
        />
      </button>

      {/* Floating Menu List */}
      {isOpen && (
        <ul className="absolute z-50 w-full mt-2 bg-bg-secondary border border-border-subtle rounded-2xl shadow-2xl py-2 max-h-60 overflow-y-auto animate-in fade-in slide-in-from-top-2 duration-150 backdrop-blur-md">
          {options.map((opt) => (
            <li
              key={opt.value}
              onClick={() => {
                onChange(opt.value);
                setIsOpen(false);
              }}
              className={`px-4 py-2 text-xs flex items-center justify-between cursor-pointer hover:bg-gold/10 hover:text-gold transition-colors duration-150 ${
                opt.value === value ? 'text-gold bg-gold/5 font-medium' : 'text-text-secondary'
              }`}
            >
              <span>{opt.label}</span>
              {opt.value === value && <CheckCircle className="w-3.5 h-3.5 text-gold flex-shrink-0" />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
