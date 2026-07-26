"use client";

import { useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { BANGLADESH_DISTRICTS } from "@/data/bangladeshLocations";

interface BangladeshLocationSelectProps {
  districtValue: string;
  cityValue: string;
  districtError?: string;
  cityError?: string;
  onDistrictChange: (district: string) => void;
  onCityChange: (city: string) => void;
}

export default function BangladeshLocationSelect({
  districtValue,
  cityValue,
  districtError,
  cityError,
  onDistrictChange,
  onCityChange,
}: BangladeshLocationSelectProps) {
  const districtInputId = useId();
  const cityInputId = useId();

  const [districtOpen, setDistrictOpen] = useState(false);
  const [districtSearch, setDistrictSearch] = useState("");

  const [cityOpen, setCityOpen] = useState(false);
  const [citySearch, setCitySearch] = useState("");

  const districtRef = useRef<HTMLDivElement>(null);
  const cityRef = useRef<HTMLDivElement>(null);

  const selectedDistrictObj = useMemo(
    () => BANGLADESH_DISTRICTS.find((d) => d.name.toLowerCase() === districtValue.toLowerCase()),
    [districtValue],
  );

  const filteredDistricts = useMemo(() => {
    const query = districtSearch.trim().toLowerCase();
    if (!query) return BANGLADESH_DISTRICTS;
    return BANGLADESH_DISTRICTS.filter(
      (d) =>
        d.name.toLowerCase().includes(query) ||
        d.division.toLowerCase().includes(query),
    );
  }, [districtSearch]);

  const availableUpazilas = useMemo(() => {
    if (!selectedDistrictObj) return [];
    return selectedDistrictObj.upazilas;
  }, [selectedDistrictObj]);

  const filteredUpazilas = useMemo(() => {
    const query = citySearch.trim().toLowerCase();
    if (!query) return availableUpazilas;
    return availableUpazilas.filter((u) => u.toLowerCase().includes(query));
  }, [availableUpazilas, citySearch]);

  function selectDistrict(name: string) {
    onDistrictChange(name);
    onCityChange(""); // Reset upazila/city when district changes
    setDistrictOpen(false);
    setDistrictSearch("");
  }

  function selectCity(name: string) {
    onCityChange(name);
    setCityOpen(false);
    setCitySearch("");
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {/* District Dropdown */}
      <div ref={districtRef} className="relative flex flex-col gap-1.5">
        <label htmlFor={districtInputId} className="text-sm font-medium text-ink-800">
          District <span className="text-accent-500">*</span>
        </label>
        <button
          id={districtInputId}
          type="button"
          onClick={() => {
            setDistrictOpen((prev) => !prev);
            setCityOpen(false);
          }}
          className={`flex h-11 w-full items-center justify-between rounded-xl border bg-white px-3.5 text-left text-sm transition-colors ${
            districtError
              ? "border-accent-500 text-ink-900"
              : "border-gray-200 text-ink-900 hover:border-gray-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          }`}
          aria-haspopup="listbox"
          aria-expanded={districtOpen}
        >
          <span className={districtValue ? "font-medium text-ink-900" : "text-ink-400"}>
            {districtValue || "Select District"}
          </span>
          <ChevronDown className="size-4 text-ink-400" aria-hidden="true" />
        </button>
        {districtError && <p className="text-xs text-accent-500">{districtError}</p>}

        {districtOpen && (
          <div className="absolute left-0 top-full z-30 mt-1 max-h-64 w-full overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-xl">
            <div className="border-b border-gray-100 p-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink-400" aria-hidden="true" />
                <input
                  type="text"
                  value={districtSearch}
                  onChange={(e) => setDistrictSearch(e.target.value)}
                  placeholder="Search district..."
                  className="h-8 w-full rounded-lg border border-gray-200 bg-gray-50 pl-8 pr-2 text-xs text-ink-900 focus:bg-white focus:outline-none"
                  autoFocus
                />
              </div>
            </div>
            <ul className="max-h-48 overflow-y-auto p-1 text-xs" role="listbox">
              {filteredDistricts.length === 0 ? (
                <li className="p-3 text-center text-ink-400">No district found</li>
              ) : (
                filteredDistricts.map((d) => {
                  const isSelected = d.name.toLowerCase() === districtValue.toLowerCase();
                  return (
                    <li key={d.name}>
                      <button
                        type="button"
                        onClick={() => selectDistrict(d.name)}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left font-medium transition-colors ${
                          isSelected
                            ? "bg-primary-50 text-primary-700"
                            : "text-ink-800 hover:bg-gray-50"
                        }`}
                      >
                        <div>
                          <span className="block font-semibold">{d.name}</span>
                          <span className="block text-[10px] text-ink-400">{d.division} Division</span>
                        </div>
                        {isSelected && <Check className="size-3.5 text-primary-600" aria-hidden="true" />}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        )}
      </div>

      {/* City / Upazila Dropdown */}
      <div ref={cityRef} className="relative flex flex-col gap-1.5">
        <label htmlFor={cityInputId} className="text-sm font-medium text-ink-800">
          City / Upazila <span className="text-accent-500">*</span>
        </label>
        <button
          id={cityInputId}
          type="button"
          disabled={!districtValue}
          onClick={() => {
            setCityOpen((prev) => !prev);
            setDistrictOpen(false);
          }}
          className={`flex h-11 w-full items-center justify-between rounded-xl border bg-white px-3.5 text-left text-sm transition-colors ${
            cityError
              ? "border-accent-500 text-ink-900"
              : "border-gray-200 text-ink-900 hover:border-gray-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600"
          } disabled:cursor-not-allowed disabled:bg-gray-50 disabled:opacity-60`}
          aria-haspopup="listbox"
          aria-expanded={cityOpen}
        >
          <span className={cityValue ? "font-medium text-ink-900" : "text-ink-400"}>
            {!districtValue
              ? "Select District First"
              : cityValue || "Select City / Upazila"}
          </span>
          <ChevronDown className="size-4 text-ink-400" aria-hidden="true" />
        </button>
        {cityError && <p className="text-xs text-accent-500">{cityError}</p>}

        {cityOpen && districtValue && (
          <div className="absolute left-0 top-full z-30 mt-1 max-h-64 w-full overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-xl">
            <div className="border-b border-gray-100 p-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-ink-400" aria-hidden="true" />
                <input
                  type="text"
                  value={citySearch}
                  onChange={(e) => setCitySearch(e.target.value)}
                  placeholder="Search upazila / area..."
                  className="h-8 w-full rounded-lg border border-gray-200 bg-gray-50 pl-8 pr-2 text-xs text-ink-900 focus:bg-white focus:outline-none"
                  autoFocus
                />
              </div>
            </div>
            <ul className="max-h-48 overflow-y-auto p-1 text-xs" role="listbox">
              {filteredUpazilas.length === 0 ? (
                <li className="p-3 text-center text-ink-400">No upazila found</li>
              ) : (
                filteredUpazilas.map((u) => {
                  const isSelected = u.toLowerCase() === cityValue.toLowerCase();
                  return (
                    <li key={u}>
                      <button
                        type="button"
                        onClick={() => selectCity(u)}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left font-medium transition-colors ${
                          isSelected
                            ? "bg-primary-50 text-primary-700"
                            : "text-ink-800 hover:bg-gray-50"
                        }`}
                      >
                        <span>{u}</span>
                        {isSelected && <Check className="size-3.5 text-primary-600" aria-hidden="true" />}
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
