"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import styles from "./studio-picker.module.css";

type PickerOption<Id extends string> = {
  id: Id;
  label: string;
  group?: string;
  description?: string;
};

type PickerProps<Id extends string> = {
  label: string;
  variant: "style" | "shape";
  options: readonly PickerOption<Id>[];
  value: Id;
  onChange: (id: Id) => void;
  renderIcon?: (id: Id) => ReactNode;
  disabled?: boolean;
};

export function StudioPicker<Id extends string>({
  label, variant, options, value, onChange, renderIcon, disabled = false,
}: PickerProps<Id>) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const search = useRef({ text: "", time: 0 });
  const scrollToActive = useRef(false);
  const [activeId, setActiveId] = useState<Id | null>(null);
  const [hideTip, setHideTip] = useState(false);
  const selected = options.find(option => option.id === value) ?? options[0];
  const open = activeId !== null && !disabled;
  const showTip = variant === "style" && selected?.description && !open && !hideTip;
  const groups = new Map<string, PickerOption<Id>[]>();
  for (const option of options) {
    const name = option.group ?? "";
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name)!.push(option);
  }
  const ordered = Array.from(groups.values()).flat();
  const optionId = (key: Id) => `${id}-option-${key}`;

  useEffect(() => {
    if (!open) return;
    function dismiss(e: Event) {
      if (e.target instanceof Node && !root.current?.contains(e.target)) setActiveId(null);
    }
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    function positionMenu() {
      if (!root.current || !menu.current) return;
      const bounds = root.current.getBoundingClientRect();
      const below = window.innerHeight - bounds.bottom;
      const above = bounds.top;
      const useTop = below < 280 && above > below;
      menu.current.dataset.side = useTop ? "top" : "bottom";
      menu.current.style.setProperty("--picker-available", `${Math.max(0, (useTop ? above : below) - 14)}px`);
    }
    positionMenu();
    window.addEventListener("resize", positionMenu);
    document.addEventListener("scroll", positionMenu, true);
    return () => {
      window.removeEventListener("resize", positionMenu);
      document.removeEventListener("scroll", positionMenu, true);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open || !scrollToActive.current || !menu.current) return;
    const item = document.getElementById(`${id}-option-${activeId}`);
    if (!item) return;
    const listBounds = menu.current.getBoundingClientRect();
    const row = item.getBoundingClientRect();
    if (row.top < listBounds.top) menu.current.scrollTop += row.top - listBounds.top;
    else if (row.bottom > listBounds.bottom) menu.current.scrollTop += row.bottom - listBounds.bottom;
  }, [activeId, id, open]);

  function moveTo(key: Id) {
    scrollToActive.current = true;
    setActiveId(key);
  }

  function close() {
    search.current = { text: "", time: 0 };
    setHideTip(true);
    setActiveId(null);
  }

  function choose(key: Id) {
    onChange(key);
    close();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (!selected || event.nativeEvent.isComposing || event.ctrlKey || event.metaKey) return;
    const index = ordered.findIndex(option => option.id === (activeId ?? selected.id));
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp":
      case "ArrowLeft":
      case "ArrowRight": {
        const horizontal = event.key === "ArrowRight" || event.key === "ArrowLeft";
        if (horizontal && (!open || variant !== "shape")) return;
        event.preventDefault();
        const step = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : -1;
        const next = open ? Math.max(0, Math.min(ordered.length - 1, index + step)) : index;
        moveTo(ordered[next].id);
        return;
      }
      case "Home":
      case "End":
        event.preventDefault();
        moveTo(ordered[event.key === "Home" ? 0 : ordered.length - 1].id);
        return;
      case "Enter":
      case " ":
        event.preventDefault();
        if (open && activeId !== null) choose(activeId);
        else moveTo(selected.id);
        return;
      case "Escape":
        if (open) {
          event.preventDefault();
          event.stopPropagation();
        }
        close();
        return;
      case "Tab":
        if (open && activeId !== null) choose(activeId);
        return;
    }
    if (event.key.length !== 1 || event.altKey) return;
    event.preventDefault();
    const letter = event.key.toLocaleLowerCase();
    const time = Date.now();
    const previous = time - search.current.time < 700 ? search.current.text : "";
    const query = previous === letter ? letter : previous + letter;
    search.current = { text: query, time };
    const offset = query.length === 1 ? 1 : 0;
    for (let n = 0; n < ordered.length; n++) {
      const candidate = ordered[(index + offset + n) % ordered.length];
      if (candidate.label.toLocaleLowerCase().startsWith(query)) {
        moveTo(candidate.id);
        return;
      }
    }
  }

  return (
    <div ref={root} className={styles.root} data-variant={variant} data-open={open}>
      <label id={`${id}-label`} htmlFor={id} className={styles.label}>{label}</label>
      <button ref={trigger} type="button" id={id} role="combobox" className={styles.trigger}
        aria-labelledby={`${id}-label`} aria-haspopup="listbox" aria-expanded={open}
        aria-controls={open ? `${id}-menu` : undefined}
        aria-activedescendant={open && activeId !== null ? optionId(activeId) : undefined}
        aria-describedby={showTip ? `${id}-tip` : undefined} disabled={disabled || !selected}
        onPointerEnter={() => setHideTip(false)} onFocus={() => setHideTip(false)}
        onClick={() => { if (open) close(); else if (selected) moveTo(selected.id); }}
        onKeyDown={handleKeyDown}>
        {renderIcon && selected && <span className={styles.triggerIcon} aria-hidden="true">{renderIcon(selected.id)}</span>}
        <span className={styles.value}>{selected?.label}</span>
        <ChevronDown className={styles.chevron} size={16} aria-hidden="true" />
      </button>
      {showTip && <span role="tooltip" id={`${id}-tip`} className={styles.tooltip}>{selected.description}</span>}
      {open && (
        <div ref={menu} role="listbox" id={`${id}-menu`} aria-labelledby={`${id}-label`} className={styles.menu}>
          {Array.from(groups, ([name, entries]) => (
            <div key={name} className={styles.group} role={name ? "group" : "presentation"} aria-label={name || undefined}>
              {name && <span aria-hidden="true" className={styles.groupLabel}>{name}</span>}
              {entries.map(option => (
                <div key={option.id} id={optionId(option.id)} role="option" aria-label={option.label}
                  aria-selected={option.id === value} data-active={option.id === activeId} className={styles.option}
                  aria-describedby={option.description ? `${optionId(option.id)}-description` : undefined}
                  onPointerMove={event => {
                    if (event.pointerType === "touch" || activeId === option.id) return;
                    scrollToActive.current = false;
                    setActiveId(option.id);
                  }}
                  onMouseDown={event => event.preventDefault()}
                  onClick={() => { trigger.current?.focus({ preventScroll: true }); choose(option.id); }}>
                  {renderIcon && <span className={styles.optionIcon} aria-hidden="true">{renderIcon(option.id)}</span>}
                  <span className={styles.optionText}>
                    <span className={styles.optionLabel}>{option.label}</span>
                    {option.description && <span id={`${optionId(option.id)}-description`} className={styles.description}>{option.description}</span>}
                  </span>
                  {option.id === value && <Check className={styles.check} size={15} aria-hidden="true" />}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
