'use client';

import React, {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/utils/cn';

interface SelectContextValue {
  value: string;
  onValueChange: (val: string) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  disabled?: boolean;
  labelsMap: Map<string, ReactNode>;
  listboxId: string;
}

const SelectContext = createContext<SelectContextValue | null>(null);

function useSelectContext() {
  const ctx = useContext(SelectContext);
  if (!ctx) {
    throw new Error('Select components must be used within a <Select>');
  }
  return ctx;
}

function collectSelectItemLabels(children: ReactNode, map: Map<string, ReactNode>) {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    const props = child.props as {
      value?: unknown;
      children?: ReactNode;
      __isSelectItem?: boolean;
    };
    const childType = child.type as { displayName?: string };
    if (
      childType?.displayName === 'SelectItem' ||
      (typeof props.value === 'string' && props.children !== undefined)
    ) {
      if (typeof props.value === 'string') {
        map.set(props.value, props.children);
      }
    }
    if (props.children) {
      collectSelectItemLabels(props.children, map);
    }
  });
}

export interface SelectProps {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean;
  name?: string;
  required?: boolean;
  children: ReactNode;
}

export function Select({
  value,
  defaultValue = '',
  onValueChange,
  disabled = false,
  children,
}: SelectProps) {
  const [internalValue, setInternalValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const resolvedValue = value !== undefined ? value : internalValue;

  const labelsMap = useMemo(() => {
    const map = new Map<string, ReactNode>();
    collectSelectItemLabels(children, map);
    return map;
  }, [children]);

  const handleSelect = (nextVal: string) => {
    if (disabled) return;
    if (value === undefined) {
      setInternalValue(nextVal);
    }
    onValueChange?.(nextVal);
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <SelectContext.Provider
      value={{
        value: resolvedValue,
        onValueChange: handleSelect,
        open,
        setOpen,
        disabled,
        labelsMap,
        listboxId,
      }}
    >
      <div ref={containerRef} className="relative inline-block w-full">
        {children}
      </div>
    </SelectContext.Provider>
  );
}

export interface SelectTriggerProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children?: ReactNode;
}

export function SelectTrigger({
  className,
  children,
  disabled: triggerDisabled,
  ...props
}: SelectTriggerProps) {
  const { open, setOpen, disabled, listboxId } = useSelectContext();
  const isDisabled = Boolean(disabled || triggerDisabled);

  return (
    <button
      type="button"
      role="combobox"
      aria-expanded={open}
      aria-controls={listboxId}
      disabled={isDisabled}
      onClick={() => !isDisabled && setOpen(!open)}
      className={cn(
        'flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-stone-300 bg-white px-3 py-2 text-left text-xs font-semibold text-[#231812] shadow-2xs transition-colors hover:border-stone-400 focus:border-[#F37021] focus:outline-none focus:ring-2 focus:ring-[#F37021]/20 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:opacity-60 cursor-pointer',
        open && 'border-[#F37021] ring-2 ring-[#F37021]/20',
        className
      )}
      {...props}
    >
      <span className="truncate flex-1">{children}</span>
      <ChevronDown
        className={cn(
          'h-3.5 w-3.5 shrink-0 text-stone-500 transition-transform duration-150',
          open && 'rotate-180 text-[#F37021]'
        )}
      />
    </button>
  );
}

export interface SelectValueProps {
  placeholder?: ReactNode;
  children?: ReactNode;
}

export function SelectValue({ placeholder, children }: SelectValueProps) {
  const { value, labelsMap } = useSelectContext();

  if (children !== undefined && children !== null) {
    return <>{children}</>;
  }

  const matchedLabel = labelsMap.get(value);
  if (matchedLabel !== undefined) {
    return <>{matchedLabel}</>;
  }

  if (value) {
    return <>{value}</>;
  }

  return <span className="text-stone-400">{placeholder || 'Select...'}</span>;
}

export interface SelectContentProps extends HTMLAttributes<HTMLDivElement> {
  align?: 'start' | 'end' | 'center';
  position?: 'popper' | 'item-aligned';
  children: ReactNode;
}

export function SelectContent({
  className,
  align = 'start',
  children,
  ...props
}: SelectContentProps) {
  const { open, listboxId } = useSelectContext();

  if (!open) return null;

  return (
    <div
      id={listboxId}
      role="listbox"
      data-scroll-lock-allow="true"
      className={cn(
        'absolute z-[70] mt-1.5 max-h-64 min-w-full overflow-y-auto overscroll-contain rounded-xl border border-stone-200 bg-white p-1.5 text-xs text-[#231812] shadow-xl animate-in fade-in zoom-in-95 duration-150',
        align === 'end' ? 'right-0' : 'left-0',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function SelectGroup({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('space-y-0.5', className)} {...props}>
      {children}
    </div>
  );
}

export function SelectLabel({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-stone-400', className)}
      {...props}
    >
      {children}
    </div>
  );
}

export interface SelectItemProps extends HTMLAttributes<HTMLDivElement> {
  value: string;
  disabled?: boolean;
  children: ReactNode;
}

export function SelectItem({
  value: itemValue,
  disabled = false,
  className,
  children,
  ...props
}: SelectItemProps) {
  const { value, onValueChange } = useSelectContext();
  const isSelected = value === itemValue;

  return (
    <div
      role="option"
      aria-selected={isSelected}
      aria-disabled={disabled}
      onClick={() => {
        if (!disabled) {
          onValueChange(itemValue);
        }
      }}
      className={cn(
        'relative flex w-full select-none items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs font-medium outline-none transition-colors cursor-pointer',
        isSelected
          ? 'bg-orange-50 text-[#F37021] font-bold'
          : 'text-[#231812] hover:bg-stone-100',
        disabled && 'pointer-events-none opacity-45',
        className
      )}
      {...props}
    >
      <span className="truncate">{children}</span>
      {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-[#F37021]" />}
    </div>
  );
}
SelectItem.displayName = 'SelectItem';

export function SelectSeparator({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('-mx-1 my-1 h-px bg-stone-100', className)} {...props} />;
}
