"use client";

import { useMemo, useState } from "react";
import { SUGGESTED_FIRMS, normalizeFirmName } from "@/lib/firms";

type FirmComboboxProps = {
  value: string;
  onChange: (value: string) => void;
  userFirms: string[];
};

export function FirmCombobox({ value, onChange, userFirms }: FirmComboboxProps) {
  const [open, setOpen] = useState(false);
  const query = value;
  const normalized = normalizeFirmName(query);

  const options = useMemo(() => {
    const seen = new Set<string>();
    const list: { name: string; source: "saved" | "suggested" }[] = [];
    for (const name of userFirms) {
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({ name, source: "saved" });
    }
    for (const name of SUGGESTED_FIRMS) {
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({ name, source: "suggested" });
    }
    const q = normalized.toLowerCase();
    return q ? list.filter((item) => item.name.toLowerCase().includes(q)) : list;
  }, [normalized, userFirms]);

  const exactMatch = options.some((item) => item.name.toLowerCase() === normalized.toLowerCase())
    || userFirms.some((name) => name.toLowerCase() === normalized.toLowerCase())
    || SUGGESTED_FIRMS.some((name) => name.toLowerCase() === normalized.toLowerCase());

  return (
    <div className="combo">
      <input
        value={value}
        placeholder="Search a firm or type your own"
        autoComplete="off"
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
        }}
        onBlur={() => {
          window.setTimeout(() => setOpen(false), 120);
        }}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls="firm-combobox-list"
      />
      {open && (
        <div className="combo-list" role="listbox" id="firm-combobox-list">
          {options.map((item) => (
            <button
              type="button"
              className="combo-item"
              key={`${item.source}-${item.name}`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                onChange(item.name);
                setOpen(false);
              }}
            >
              {item.name}
              <span className="combo-meta">{item.source === "saved" ? "Your firm" : "Suggested"}</span>
            </button>
          ))}
          {normalized && !exactMatch && (
            <button
              type="button"
              className="combo-add"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                onChange(normalized);
                setOpen(false);
              }}
            >
              Add custom firm “{normalized}”
            </button>
          )}
          {options.length === 0 && !normalized && (
            <div className="combo-item muted">Start typing a firm name</div>
          )}
        </div>
      )}
      <div className="hint">Pick a partner firm or type any custom firm name. Custom firms save to your account.</div>
    </div>
  );
}
