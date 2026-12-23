"use client";

import { useMemo, useState } from "react";
import { Ban, Check, ChevronDown, Plus, Search, X } from "lucide-react";
import {
  buildVersionPatternOptions,
  normalizeVersionRule,
  versionMatchesDeprecationRule,
} from "@/lib/platforms";

interface DeprecationRulePickerProps {
  /** Concrete release versions available on the app (e.g. ["2.1.0", "1.1.4", "1.1.0", "1.0.0"]) */
  availableVersions: string[];
  /** Currently active deprecation rules (e.g. ["1.x", "1.1.x", "0.9.5"]) */
  selectedRules: string[];
  /** Called whenever rules are added/removed/toggled */
  onChange: (nextRules: string[]) => void;
  /** Disables interaction while an async save is in flight */
  disabled?: boolean;
  /** Compact mode for inline Admin panel on App Detail page */
  compact?: boolean;
}

export function DeprecationRulePicker({
  availableVersions,
  selectedRules,
  onChange,
  disabled = false,
  compact = false,
}: DeprecationRulePickerProps) {
  const [filterKind, setFilterKind] = useState<"all" | "major" | "minor" | "exact">(
    "all"
  );
  const [comboInput, setComboInput] = useState("");
  const [comboOpen, setComboOpen] = useState(false);

  const normalizedSelected = useMemo(
    () =>
      selectedRules
        .map((r) => normalizeVersionRule(r))
        .filter(Boolean),
    [selectedRules]
  );

  const selectedSet = useMemo(
    () => new Set(normalizedSelected),
    [normalizedSelected]
  );

  const options = useMemo(
    () => buildVersionPatternOptions(availableVersions),
    [availableVersions]
  );

  const filteredOptions = useMemo(() => {
    const q = normalizeVersionRule(comboInput);
    return options.filter((opt) => {
      if (filterKind !== "all" && opt.kind !== filterKind) return false;
      if (q && !opt.rule.includes(q) && !opt.displayLabel.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [options, filterKind, comboInput]);

  const comboSuggestions = useMemo(() => {
    const q = normalizeVersionRule(comboInput);
    return options
      .filter(
        (opt) =>
          !selectedSet.has(opt.rule) &&
          (!q ||
            opt.rule.includes(q) ||
            opt.displayLabel.toLowerCase().includes(q))
      )
      .slice(0, 10);
  }, [options, selectedSet, comboInput]);

  function addRule(raw: string) {
    if (disabled) return;
    const clean = normalizeVersionRule(raw);
    if (!clean) return;
    if (selectedSet.has(clean)) {
      setComboInput("");
      setComboOpen(false);
      return;
    }
    onChange([...selectedRules, clean]);
    setComboInput("");
    setComboOpen(false);
  }

  function removeRule(ruleToRemove: string) {
    if (disabled) return;
    const norm = normalizeVersionRule(ruleToRemove);
    onChange(
      selectedRules.filter((r) => normalizeVersionRule(r) !== norm)
    );
  }

  function toggleRule(rule: string) {
    if (disabled) return;
    const norm = normalizeVersionRule(rule);
    if (selectedSet.has(norm)) {
      removeRule(norm);
    } else {
      addRule(norm);
    }
  }

  const majorCount = options.filter((o) => o.kind === "major").length;
  const minorCount = options.filter((o) => o.kind === "minor").length;
  const exactCount = options.filter((o) => o.kind === "exact").length;

  return (
    <div className="space-y-3">
      {/* Combobox Input + Quick Add */}
      <div className="relative">
        <div className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="apk-text-muted pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2" />
            <input
              type="text"
              disabled={disabled}
              value={comboInput}
              onFocus={() => setComboOpen(true)}
              onBlur={() => setTimeout(() => setComboOpen(false), 160)}
              onChange={(e) => {
                setComboInput(e.target.value);
                setComboOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addRule(comboInput);
                }
              }}
              placeholder="Select or type pattern (e.g. v1.x, v1.1.x, v2.0.1)..."
              className="apk-input w-full rounded-xl py-2 pl-9 pr-8 font-mono text-xs"
            />
            <button
              type="button"
              disabled={disabled}
              onClick={() => setComboOpen((o) => !o)}
              aria-label="Toggle version pattern combobox"
              className="apk-text-muted absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer p-1"
            >
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${
                  comboOpen ? "rotate-180" : ""
                }`}
              />
            </button>
          </div>

          <button
            type="button"
            disabled={disabled || !normalizeVersionRule(comboInput)}
            onClick={() => addRule(comboInput)}
            className="apk-btn-danger inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold disabled:opacity-45"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Rule
          </button>
        </div>

        {/* Combobox Dropdown Suggestions */}
        {comboOpen && (comboSuggestions.length > 0 || normalizeVersionRule(comboInput)) && (
          <div className="apk-card-elevated absolute left-0 right-0 z-30 mt-1.5 max-h-56 overflow-y-auto rounded-2xl p-1.5 shadow-xl">
            {normalizeVersionRule(comboInput) &&
              !selectedSet.has(normalizeVersionRule(comboInput)) && (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    addRule(comboInput);
                  }}
                  className="apk-inset mb-1 flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold transition hover:border-rose-500/50"
                >
                  <span className="apk-accent-rose flex items-center gap-1.5 font-mono">
                    <Plus className="h-3.5 w-3.5" />
                    Deprecate pattern &quot;v{normalizeVersionRule(comboInput)}&quot;
                  </span>
                  <span className="apk-text-muted text-[10px]">Custom rule</span>
                </button>
              )}

            {comboSuggestions.map((opt) => (
              <button
                key={opt.rule}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  addRule(opt.rule);
                }}
                className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition hover:bg-rose-500/10"
              >
                <span className="flex items-center gap-2">
                  <span className="apk-text-primary font-mono font-bold">
                    {opt.displayLabel}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase ${
                      opt.kind === "major"
                        ? "apk-badge-deprecated"
                        : opt.kind === "minor"
                          ? "apk-badge-prerelease"
                          : "apk-badge-previous"
                    }`}
                  >
                    {opt.kind === "major"
                      ? "Major branch"
                      : opt.kind === "minor"
                        ? "Minor branch"
                        : "Exact"}
                  </span>
                </span>
                <span className="apk-text-muted text-[10px] font-semibold">
                  {opt.matchedVersions.length} release
                  {opt.matchedVersions.length === 1 ? "" : "s"}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Active Deprecated Rules Chips */}
      {normalizedSelected.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="apk-text-muted text-[10px] font-bold uppercase tracking-wider">
            Active Blocks ({normalizedSelected.length}):
          </span>
          {normalizedSelected.map((rule) => {
            const matchCount = availableVersions.filter((v) =>
              versionMatchesDeprecationRule(v, rule)
            ).length;
            return (
              <span
                key={rule}
                className="apk-badge-deprecated inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-[11px] font-extrabold"
              >
                <Ban className="h-3 w-3" />
                <span>v{rule}</span>
                {availableVersions.length > 0 && (
                  <span className="opacity-75 text-[10px]">
                    ({matchCount})
                  </span>
                )}
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => removeRule(rule)}
                  aria-label={`Remove v${rule}`}
                  className="ml-0.5 cursor-pointer rounded-full p-0.5 transition hover:bg-rose-500/20 disabled:opacity-40"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            );
          })}
        </div>
      )}

      {/* Checkbox Selector Grid for Major (v1.x), Minor (v1.1.x), and Exact Versions */}
      {options.length > 0 ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: "all", label: `All (${options.length})` },
                  { id: "major", label: `Major v1.x (${majorCount})` },
                  { id: "minor", label: `Minor v1.1.x (${minorCount})` },
                  { id: "exact", label: `Exact (${exactCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterKind(tab.id)}
                  className={`cursor-pointer rounded-lg px-2.5 py-1 text-[10px] font-bold transition ${
                    filterKind === tab.id ? "apk-pill-active" : "apk-pill"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="apk-text-muted text-[10px]">
              Check any branch or version to block downloads
            </span>
          </div>

          <div
            className={`grid grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2 ${
              compact ? "max-h-44 lg:grid-cols-3" : "max-h-56 lg:grid-cols-3"
            }`}
          >
            {filteredOptions.map((opt) => {
              const directlyChecked = selectedSet.has(opt.rule);
              const coveredByParent =
                !directlyChecked &&
                opt.matchedVersions.length > 0 &&
                opt.matchedVersions.every((ver) =>
                  normalizedSelected.some((r) =>
                    versionMatchesDeprecationRule(ver, r)
                  )
                );

              return (
                <label
                  key={opt.rule}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition ${
                    directlyChecked
                      ? "apk-badge-deprecated"
                      : coveredByParent
                        ? "apk-inset border-rose-500/35 opacity-85"
                        : "apk-card hover:border-rose-500/45"
                  } ${disabled ? "pointer-events-none opacity-60" : ""}`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <input
                      type="checkbox"
                      disabled={disabled}
                      checked={directlyChecked}
                      onChange={() => toggleRule(opt.rule)}
                      className="h-3.5 w-3.5 shrink-0 accent-rose-600"
                    />
                    <span className="truncate font-mono font-extrabold">
                      {opt.displayLabel}
                    </span>
                  </span>

                  <span className="flex shrink-0 items-center gap-1 text-[10px] font-semibold">
                    {coveredByParent ? (
                      <span className="apk-accent-rose inline-flex items-center gap-0.5 text-[9px] font-bold">
                        <Check className="h-2.5 w-2.5" />
                        covered
                      </span>
                    ) : (
                      <span className="apk-text-muted">
                        {opt.kind === "exact"
                          ? "exact"
                          : `${opt.matchedVersions.length} rel`}
                      </span>
                    )}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      ) : (
        <p className="apk-text-muted text-[11px]">
          Type any pattern above (e.g. <code>v1.x</code>, <code>v1.1.x</code>, or{" "}
          <code>1.0.0</code>) and click <strong>Add Rule</strong>, or test
          GitHub Live Sync to populate version checkboxes automatically.
        </p>
      )}
    </div>
  );
}
