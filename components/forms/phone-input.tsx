"use client";

import { useState } from "react";
import { AppSelect } from "@/components/common/app-select";
import { Input } from "@/components/ui/input";
import { COUNTRIES, DEFAULT_COUNTRY, countryById } from "@/lib/data/geography";
import { OTHER, joinPhone, splitPhone } from "@/lib/phone";
import type { ID } from "@/lib/types";

const CODES = [...COUNTRIES.map((c) => ({ value: c.id, label: `${c.code} ${c.dialCode.replace(/^\+/, "")}` })), { value: OTHER, label: "Other" }];

/**
 * A phone number with its dialling code, which starts as the code of
 * `countryId` and can be changed for a number from elsewhere. The value is the
 * whole number, e.g. "+258 84 123 4567", or empty.
 */
export function PhoneInput({ id, countryId, value, onChange, onBlur, invalid }: { id?: string; countryId?: ID; value: string; onChange: (value: string) => void; onBlur?: () => void; invalid?: boolean }) {
  // An empty number can't say which code was picked for it, so that is remembered here until the form's country changes.
  const [picked, setPicked] = useState<{ under?: ID; code: string } | null>(null);
  const split = splitPhone(value, countryId ?? DEFAULT_COUNTRY);
  const code = value ? split.countryId : picked && picked.under === countryId ? picked.code : (countryId ?? DEFAULT_COUNTRY);
  const example = countryById(code);
  return (
    <div className="flex gap-2">
      <AppSelect
        value={code}
        options={CODES}
        aria-label="Country code"
        className="w-28 shrink-0"
        onChange={(next) => {
          setPicked({ under: countryId, code: next });
          const rest = split.national.replace(/^\+/, "");
          onChange(next === OTHER ? rest && `+${rest}` : joinPhone(next, rest));
        }}
      />
      <Input
        id={id}
        type="tel"
        value={split.national}
        placeholder={example ? "0".repeat(example.phoneDigits[1]).replace(/^(0{2})(0{3})(0+)$/, "$1 $2 $3") : "+44 20 0000 0000"}
        aria-invalid={invalid}
        onBlur={onBlur}
        onChange={(e) => {
          const typed = e.target.value;
          // A whole number pasted with its own code brings its country along.
          if (/^(\+|00[1-9])/.test(typed)) return onChange(typed.replace(/^00/, "+"));
          onChange(code === OTHER ? typed && `+${typed}` : joinPhone(code, typed));
        }}
      />
    </div>
  );
}
