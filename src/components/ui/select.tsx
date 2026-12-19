"use client";

import * as React from "react";
import { Select as SelectPrimitive } from "radix-ui";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Sentinel used internally because Radix Select items cannot use an empty string value.
 * AppSelect transparently maps "" <-> EMPTY_SELECT_VALUE for both controlled state
 * and HTML <form> submissions.
 */
export const EMPTY_SELECT_VALUE = "__km_empty__";

export const Select = SelectPrimitive.Root;
export const SelectGroup = SelectPrimitive.Group;
export const SelectValue = SelectPrimitive.Value;

export const SelectTrigger = React.forwardRef<
  React.ComponentRef<typeof SelectPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger>
>(({ className, children, ...props }, ref) => (
  <SelectPrimitive.Trigger
    ref={ref}
    className={cn(
      "group relative flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-border-strong bg-surface px-3 text-left text-sm text-foreground transition-colors hover:border-foreground-subtle/60 focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/25 data-[state=open]:border-accent data-[state=open]:ring-2 data-[state=open]:ring-accent/20 data-[placeholder]:text-foreground-subtle disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer [&>span]:truncate",
      className
    )}
    {...props}
  >
    {children}
    <SelectPrimitive.Icon asChild>
      <ChevronDown
        className="select-chevron h-4 w-4 shrink-0 text-foreground-subtle group-hover:text-foreground-muted"
        aria-hidden="true"
      />
    </SelectPrimitive.Icon>
  </SelectPrimitive.Trigger>
));
SelectTrigger.displayName = "SelectTrigger";

const SelectScrollUpButton = React.forwardRef<
  React.ComponentRef<typeof SelectPrimitive.ScrollUpButton>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollUpButton>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollUpButton
    ref={ref}
    className={cn(
      "flex items-center justify-center py-1 text-foreground-subtle",
      className
    )}
    {...props}
  >
    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
  </SelectPrimitive.ScrollUpButton>
));
SelectScrollUpButton.displayName = "SelectScrollUpButton";

const SelectScrollDownButton = React.forwardRef<
  React.ComponentRef<typeof SelectPrimitive.ScrollDownButton>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollDownButton>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollDownButton
    ref={ref}
    className={cn(
      "flex items-center justify-center py-1 text-foreground-subtle",
      className
    )}
    {...props}
  >
    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
  </SelectPrimitive.ScrollDownButton>
));
SelectScrollDownButton.displayName = "SelectScrollDownButton";

export const SelectContent = React.forwardRef<
  React.ComponentRef<typeof SelectPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Content>
>(({ className, children, position = "popper", sideOffset = 6, ...props }, ref) => (
  <SelectPrimitive.Portal>
    <SelectPrimitive.Content
      ref={ref}
      position={position}
      sideOffset={sideOffset}
      className={cn(
        "select-popover relative z-50 max-h-[min(20rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-xl border border-border-strong/80 bg-surface-elevated/98 text-foreground backdrop-blur-md",
        position === "popper" &&
          "w-[max-content] max-w-[min(24rem,calc(100vw-1.5rem))]",
        className
      )}
      {...props}
    >
      <SelectScrollUpButton />
      <SelectPrimitive.Viewport
        className={cn(
          "p-1.5",
          position === "popper" && "min-w-[var(--radix-select-trigger-width)]"
        )}
      >
        {children}
      </SelectPrimitive.Viewport>
      <SelectScrollDownButton />
    </SelectPrimitive.Content>
  </SelectPrimitive.Portal>
));
SelectContent.displayName = "SelectContent";

export const SelectItem = React.forwardRef<
  React.ComponentRef<typeof SelectPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Item>
>(({ className, children, ...props }, ref) => (
  <SelectPrimitive.Item
    ref={ref}
    className={cn(
      "relative flex w-full select-none items-center rounded-lg py-2 pl-3 pr-9 text-sm text-foreground-muted outline-none transition-colors cursor-pointer data-[disabled]:pointer-events-none data-[disabled]:opacity-45 data-[highlighted]:bg-accent-soft data-[highlighted]:text-accent data-[state=checked]:font-medium data-[state=checked]:text-foreground",
      className
    )}
    {...props}
  >
    <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    <span className="absolute right-2.5 flex h-4 w-4 items-center justify-center">
      <SelectPrimitive.ItemIndicator>
        <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
      </SelectPrimitive.ItemIndicator>
    </span>
  </SelectPrimitive.Item>
));
SelectItem.displayName = "SelectItem";

export interface AppSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface AppSelectProps {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  options: AppSelectOption[];
  placeholder?: string;
  "aria-label"?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  contentClassName?: string;
  leadingIcon?: React.ReactNode;
  align?: "start" | "center" | "end";
}

function encodeSelectValue(v: string | undefined): string | undefined {
  if (v === undefined) return undefined;
  return v === "" ? EMPTY_SELECT_VALUE : v;
}

function decodeSelectValue(v: string): string {
  return v === EMPTY_SELECT_VALUE ? "" : v;
}

/**
 * Ergonomic, accessible Radix-based dropdown matching KaaryaMatch's rounded
 * design language across both light and dark modes. Supports controlled state,
 * uncontrolled `defaultValue`, and standard HTML `<form>` / `FormData` via `name`.
 */
export function AppSelect({
  id,
  name,
  value,
  defaultValue,
  onValueChange,
  options,
  placeholder = "Select an option",
  "aria-label": ariaLabel,
  disabled,
  required,
  className,
  contentClassName,
  leadingIcon,
  align = "start",
}: AppSelectProps) {
  const isControlled = value !== undefined;
  const [internalValue, setInternalValue] = React.useState(defaultValue ?? "");
  const effectiveValue = isControlled ? value : internalValue;

  const handleChange = React.useCallback(
    (raw: string) => {
      const decoded = decodeSelectValue(raw);
      if (!isControlled) setInternalValue(decoded);
      onValueChange?.(decoded);
    },
    [isControlled, onValueChange]
  );

  return (
    <>
      {name ? (
        <input
          type="hidden"
          name={name}
          value={effectiveValue}
          disabled={disabled}
        />
      ) : null}
      <SelectPrimitive.Root
        value={isControlled ? encodeSelectValue(value) : undefined}
        defaultValue={
          !isControlled ? encodeSelectValue(defaultValue ?? "") : undefined
        }
        onValueChange={handleChange}
        disabled={disabled}
        required={required}
      >
        <SelectTrigger
          id={id}
          aria-label={ariaLabel}
          className={cn(leadingIcon && "pl-9", className)}
        >
          {leadingIcon ? (
            <span
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-foreground-subtle"
              aria-hidden="true"
            >
              {leadingIcon}
            </span>
          ) : null}
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent align={align} className={contentClassName}>
          {options.map((opt) => (
            <SelectItem
              key={opt.value === "" ? EMPTY_SELECT_VALUE : opt.value}
              value={opt.value === "" ? EMPTY_SELECT_VALUE : opt.value}
              disabled={opt.disabled}
            >
              {opt.label}
            </SelectItem>
          ))}
        </SelectContent>
      </SelectPrimitive.Root>
    </>
  );
}
