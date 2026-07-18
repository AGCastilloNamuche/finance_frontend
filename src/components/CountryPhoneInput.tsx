import {
  type FocusEventHandler,
  type KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { IconCheck, IconChevronDown, IconSearch } from "@tabler/icons-react";
import {
  AsYouType,
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js/min";

type CountryPhoneInputProps = {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  defaultCountry?: CountryCode;
  disabled?: boolean;
  required?: boolean;
  onBlur?: FocusEventHandler<HTMLInputElement>;
  onFocus?: FocusEventHandler<HTMLInputElement>;
};

type CountryOption = {
  code: CountryCode;
  callingCode: string;
  flag: string;
  name: string;
};

const regionNames = new Intl.DisplayNames(["es"], { type: "region" });
const countryCollator = new Intl.Collator("es", { sensitivity: "base" });

const countryFlag = (country: CountryCode) =>
  country
    .toUpperCase()
    .split("")
    .map((character) => String.fromCodePoint(127397 + character.charCodeAt(0)))
    .join("");

const COUNTRY_OPTIONS: CountryOption[] = getCountries()
  .map((code) => ({
    code,
    callingCode: getCountryCallingCode(code),
    flag: countryFlag(code),
    name: regionNames.of(code) ?? code,
  }))
  .sort((left, right) => countryCollator.compare(left.name, right.name));

const normalizeSearch = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

const getNationalDigits = (value: string, country: CountryCode) => {
  const parsed = parsePhoneNumberFromString(value);
  if (parsed?.country === country) return parsed.nationalNumber;

  const digits = value.replace(/\D/g, "");
  const callingCode = getCountryCallingCode(country);
  return value.startsWith("+") && digits.startsWith(callingCode)
    ? digits.slice(callingCode.length)
    : digits;
};

export default function CountryPhoneInput({
  id,
  name,
  label,
  value,
  onChange,
  error,
  defaultCountry = "PE",
  disabled = false,
  required = false,
  onBlur,
  onFocus,
}: CountryPhoneInputProps) {
  const initialCountry = parsePhoneNumberFromString(value)?.country ?? defaultCountry;
  const [selectedCountry, setSelectedCountry] = useState<CountryCode>(initialCountry);
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selectedOption = useMemo(
    () => COUNTRY_OPTIONS.find((country) => country.code === selectedCountry)!,
    [selectedCountry],
  );
  const nationalDigits = getNationalDigits(value, selectedCountry);
  const formattedNumber = new AsYouType(selectedCountry).input(nationalDigits);

  const filteredCountries = useMemo(() => {
    const term = normalizeSearch(search);
    if (!term) return COUNTRY_OPTIONS;

    return COUNTRY_OPTIONS.filter((country) => {
      const searchable = normalizeSearch(
        `${country.name} ${country.code} +${country.callingCode}`,
      );
      return searchable.includes(term);
    });
  }, [search]);

  useEffect(() => {
    if (!isOpen) return;

    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
        setSearch("");
      }
    };

    document.addEventListener("mousedown", closeOnOutsideClick);
    return () => document.removeEventListener("mousedown", closeOnOutsideClick);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) searchRef.current?.focus();
  }, [isOpen]);

  const handleCountrySelect = (country: CountryOption) => {
    const currentDigits = getNationalDigits(value, selectedCountry);
    setSelectedCountry(country.code);
    setIsOpen(false);
    setSearch("");
    onChange(currentDigits ? `+${country.callingCode}${currentDigits}` : "");
  };

  const handleNumberChange = (nextValue: string) => {
    const digits = nextValue.replace(/\D/g, "");
    onChange(digits ? `+${selectedOption.callingCode}${digits}` : "");
  };

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setIsOpen(false);
      setSearch("");
      return;
    }

    if (event.key === "Enter" && filteredCountries.length === 1) {
      event.preventDefault();
      handleCountrySelect(filteredCountries[0]);
    }
  };

  return (
    <div
      className={`country-phone-field auth-field${error ? " has-error" : ""}`}
      ref={containerRef}
    >
      <label htmlFor={id}>
        {label} {required ? <span aria-hidden="true">*</span> : null}
      </label>

      <div className="country-phone-control">
        <button
          type="button"
          className="country-phone-trigger"
          onClick={() => setIsOpen((current) => !current)}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          aria-label={`País seleccionado: ${selectedOption.name}, prefijo +${selectedOption.callingCode}`}
          disabled={disabled}
        >
          <span className="country-phone-flag" aria-hidden="true">
            {selectedOption.flag}
          </span>
          <strong>+{selectedOption.callingCode}</strong>
          <IconChevronDown
            aria-hidden="true"
            size={16}
            className={isOpen ? "is-open" : ""}
          />
        </button>

        <input type="hidden" name={name} value={value} />
        <input
          id={id}
          name={`${name}-national`}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          value={formattedNumber}
          onChange={(event) => handleNumberChange(event.target.value)}
          onBlur={onBlur}
          onFocus={onFocus}
          placeholder="Número de teléfono"
          aria-invalid={error ? "true" : "false"}
          aria-describedby={error ? `${id}-error` : undefined}
          disabled={disabled}
        />

        {isOpen ? (
          <div className="country-phone-dropdown">
            <div className="country-phone-search">
              <IconSearch aria-hidden="true" size={17} />
              <input
                ref={searchRef}
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Buscar país o prefijo"
                aria-label="Buscar país o prefijo"
                autoComplete="off"
              />
            </div>

            <ul role="listbox" aria-label="Países disponibles">
              {filteredCountries.length ? (
                filteredCountries.map((country) => {
                  const isSelected = country.code === selectedCountry;
                  return (
                    <li key={country.code} role="option" aria-selected={isSelected}>
                      <button type="button" onClick={() => handleCountrySelect(country)}>
                        <span className="country-phone-flag" aria-hidden="true">
                          {country.flag}
                        </span>
                        <span>{country.name}</span>
                        <small>+{country.callingCode}</small>
                        {isSelected ? <IconCheck aria-hidden="true" size={17} /> : null}
                      </button>
                    </li>
                  );
                })
              ) : (
                <li className="country-phone-empty">No se encontraron países</li>
              )}
            </ul>
          </div>
        ) : null}
      </div>

      {error ? (
        <p className="field-error" id={`${id}-error`}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
