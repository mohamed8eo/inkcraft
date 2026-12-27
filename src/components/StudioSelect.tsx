import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown } from 'lucide-react';

export interface StudioSelectOption<T extends string = string> {
  value: T;
  label: string;
  badge?: string;
  fontFamily?: string;
}

interface StudioSelectProps<T extends string = string> {
  value: T;
  options: Array<StudioSelectOption<T>>;
  onChange: (value: T) => void;
  id?: string;
  ariaLabel?: string;
  variant?: 'pill' | 'compact';
  className?: string;
  menuMinWidth?: number;
  align?: 'start' | 'end';
  disabled?: boolean;
}

interface MenuCoords {
  top?: number;
  bottom?: number;
  left: number;
  minWidth: number;
  maxHeight: number;
  openUpward: boolean;
}

export function StudioSelect<T extends string = string>({
  value,
  options,
  onChange,
  id,
  ariaLabel,
  variant = 'pill',
  className = '',
  menuMinWidth,
  align = 'end',
  disabled = false,
}: StudioSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [coords, setCoords] = useState<MenuCoords | null>(null);

  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLUListElement | null>(null);
  const optionRefs = useRef<Array<HTMLLIElement | null>>([]);

  const selectedIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value)
  );
  const selectedOption = options[selectedIndex];

  const closeMenu = useCallback((returnFocus = false) => {
    setOpen(false);
    if (returnFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    const gap = 6;
    const viewportPad = 10;
    const estimatedMenuHeight = Math.min(options.length * 36 + 14, 260);
    const spaceBelow = window.innerHeight - rect.bottom - viewportPad - gap;
    const spaceAbove = rect.top - viewportPad - gap;
    const openUpward = spaceBelow < Math.min(estimatedMenuHeight, 160) && spaceAbove > spaceBelow;
    const availableHeight = openUpward ? spaceAbove : spaceBelow;
    const maxHeight = Math.max(120, Math.min(264, availableHeight));

    const minW = Math.max(rect.width, menuMinWidth ?? 0);
    const isRtl = getComputedStyle(trigger).direction === 'rtl';
    const alignRight = (align === 'end' && !isRtl) || (align === 'start' && isRtl);

    let left = alignRight ? rect.right - minW : rect.left;
    const maxLeft = Math.max(viewportPad, window.innerWidth - minW - viewportPad);
    left = Math.min(Math.max(viewportPad, left), maxLeft);

    setCoords({
      top: openUpward ? undefined : rect.bottom + gap,
      bottom: openUpward ? window.innerHeight - rect.top + gap : undefined,
      left,
      minWidth: minW,
      maxHeight,
      openUpward,
    });
  }, [align, menuMinWidth, options.length]);

  useLayoutEffect(() => {
    if (!open) return;
    setActiveIndex(selectedIndex);
    updatePosition();
  }, [open, selectedIndex, updatePosition]);

  // Keep menu anchored on resize; close on external scroll (allow scrolling inside listbox)
  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      closeMenu(false);
    };

    const handleScroll = (e: Event) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) return;
      closeMenu(false);
    };

    const handleResize = () => updatePosition();

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [open, closeMenu, updatePosition]);

  // Ensure keyboard-highlighted option stays visible in scrollable menus
  useEffect(() => {
    if (!open) return;
    optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  const handleSelect = (opt: StudioSelectOption<T>) => {
    onChange(opt.value);
    closeMenu(true);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;

    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setActiveIndex((i) => (i + 1) % options.length);
        break;
      case 'ArrowUp':
        e.preventDefault();
        setActiveIndex((i) => (i - 1 + options.length) % options.length);
        break;
      case 'Home':
        e.preventDefault();
        setActiveIndex(0);
        break;
      case 'End':
        e.preventDefault();
        setActiveIndex(options.length - 1);
        break;
      case 'Enter':
      case ' ': {
        e.preventDefault();
        const opt = options[activeIndex];
        if (opt) handleSelect(opt);
        break;
      }
      case 'Escape':
        e.preventDefault();
        closeMenu(true);
        break;
      case 'Tab':
        closeMenu(false);
        break;
      default:
        break;
    }
  };

  const isPill = variant === 'pill';

  const triggerClasses = isPill
    ? `inline-flex items-center justify-between gap-2 rounded-xl border-2 border-[#1e242b] bg-white px-3 py-2 text-xs sm:text-sm font-bold text-[#1b2026] transition-all outline-none focus-visible:ring-2 focus-visible:ring-[#ecd66d] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${
        open
          ? 'bg-[#fcf8e8] shadow-[2px_2px_0px_#1e242b] ring-2 ring-[#ecd66d]'
          : 'hover:bg-[#fcf8e8]'
      }`
    : `inline-flex items-center justify-between gap-1.5 rounded-lg border bg-white px-2 py-1.5 text-[11.5px] font-semibold text-[#1b2026] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[#ecd66d] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${
        open
          ? 'border-[#1e242b] bg-[#fcf8e8] shadow-[1.5px_1.5px_0px_#1e242b]'
          : 'border-[#1e242b]/35 hover:border-[#1e242b]'
      }`;

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={ariaLabel}
        aria-activedescendant={open ? `${listboxId}-opt-${activeIndex}` : undefined}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        className={`${triggerClasses} ${className}`}
      >
        <span
          className="truncate"
          style={selectedOption?.fontFamily ? { fontFamily: selectedOption.fontFamily } : undefined}
        >
          {selectedOption?.label}
        </span>
        <ChevronDown
          className={`shrink-0 text-[#5c636d] transition-transform duration-150 ${
            isPill ? 'h-4 w-4' : 'h-3.5 w-3.5'
          } ${open ? 'rotate-180 text-[#1b2026]' : ''}`}
          aria-hidden="true"
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && coords && (
              <motion.ul
                ref={menuRef}
                id={listboxId}
                role="listbox"
                aria-label={ariaLabel}
                initial={{
                  opacity: 0,
                  scale: 0.96,
                  y: coords.openUpward ? 4 : -4,
                }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{
                  opacity: 0,
                  scale: 0.97,
                  y: coords.openUpward ? 2 : -2,
                }}
                transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  position: 'fixed',
                  top: coords.top,
                  bottom: coords.bottom,
                  left: coords.left,
                  minWidth: coords.minWidth,
                  maxHeight: coords.maxHeight,
                  transformOrigin: coords.openUpward ? 'bottom center' : 'top center',
                }}
                className="z-[110] overflow-y-auto overflow-x-hidden rounded-xl border-2 border-[#1e242b] bg-[#fcf8e8] p-1 shadow-[4px_4px_0px_#1e242b] focus:outline-none"
              >
                {options.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === activeIndex;

                  return (
                    <li
                      key={opt.value}
                      ref={(el) => {
                        optionRefs.current[idx] = el;
                      }}
                      id={`${listboxId}-opt-${idx}`}
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onMouseDown={(e) => {
                        // Prevent trigger blur before selection runs
                        e.preventDefault();
                      }}
                      onClick={() => handleSelect(opt)}
                      className={`flex items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-start text-xs font-bold transition-colors cursor-pointer select-none border ${
                        isSelected
                          ? 'bg-[#ecd66d] text-[#1b2026] border-[#1e242b] shadow-[1px_1px_0px_#1e242b]'
                          : isHighlighted
                            ? 'bg-[#ece7d8] text-[#1b2026] border-transparent'
                            : 'text-[#1b2026] border-transparent'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="truncate"
                          style={opt.fontFamily ? { fontFamily: opt.fontFamily, fontSize: '13.5px' } : undefined}
                        >
                          {opt.label}
                        </span>
                        {opt.badge && (
                          <span className="shrink-0 rounded border border-[#1e242b]/25 bg-white/80 px-1 py-0.5 text-[9.5px] font-extrabold text-[#5c636d]">
                            {opt.badge}
                          </span>
                        )}
                      </span>
                      <Check
                        className={`h-3.5 w-3.5 shrink-0 text-[#245c43] transition-opacity ${
                          isSelected ? 'opacity-100' : 'opacity-0'
                        }`}
                        aria-hidden="true"
                      />
                    </li>
                  );
                })}
              </motion.ul>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
