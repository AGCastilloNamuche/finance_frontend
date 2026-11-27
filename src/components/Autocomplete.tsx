import {
  useState,
  useEffect,
  useRef,
  useCallback,
  useMemo,
  type ChangeEvent,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";

export interface AutocompleteOption {
  value: string | number;
  label: string;
  description?: string;
}

interface AutocompleteProps {
  id?: string;
  label?: string;
  options: AutocompleteOption[];
  value: string | number;
  onChange: (value: string | number) => void;
  placeholder?: string;
  error?: string;
  required?: boolean;
}

const normalizeText = (text: string) => text.trim().toLowerCase();

export default function Autocomplete({
  id,
  label,
  options,
  value,
  onChange,
  placeholder = "Buscar...",
  error,
  required
}: AutocompleteProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => String(opt.value) === String(value)),
    [options, value]
  );

  const exactMatch = useCallback(
    (text: string) =>
      options.find((opt) => normalizeText(opt.label) === normalizeText(text)),
    [options]
  );

  const emitChange = useCallback(
    (nextValue: string | number) => {
      if (String(nextValue) !== String(value)) {
        onChange(nextValue);
      }
    },
    [onChange, value]
  );

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        if (selectedOption) {
          setSearch(selectedOption.label);
        } else {
          setSearch("");
          onChange("");
        }
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [isOpen, selectedOption, onChange]);

  const filteredOptions = (() => {
    if (
      selectedOption &&
      normalizeText(search) === normalizeText(selectedOption.label)
    ) {
      return options;
    }
    const term = normalizeText(search);
    if (!term) return options;
    return options.filter((opt) => {
      const inLabel = opt.label.toLowerCase().includes(term);
      const inDesc = opt.description?.toLowerCase().includes(term) ?? false;
      return inLabel || inDesc;
    });
  })();

  const handleSelectOption = useCallback(
    (opt: AutocompleteOption) => {
      emitChange(opt.value);
      setSearch(opt.label);
      setIsOpen(false);
    },
    [emitChange]
  );

  const handleClear = (e: ReactMouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    emitChange("");
    setSearch("");
    setIsOpen(false);
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const nextSearch = e.target.value;
    setSearch(nextSearch);
    setIsOpen(true);

    if (!nextSearch.trim()) {
      emitChange("");
      return;
    }

    const match = exactMatch(nextSearch);
    if (match) {
      setSearch(match.label);
      emitChange(match.value);
      return;
    }

    if (selectedOption) {
      emitChange("");
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (isOpen && filteredOptions.length > 0) {
        handleSelectOption(filteredOptions[0]);
      }
    } else if (e.key === "Escape") {
      if (selectedOption) {
        setSearch(selectedOption.label);
      } else {
        setSearch("");
      }
      setIsOpen(false);
    }
  };

  const handleFocus = () => {
    if (selectedOption) {
      setSearch(selectedOption.label);
    }
    setIsOpen(true);
  };

  return (
    <div
      className={`autocomplete-container ${error ? "has-error" : ""}`}
      ref={containerRef}
      style={{ position: "relative", width: "100%" }}
    >
      {label && (
        <label htmlFor={id} className="autocomplete-label">
          {label} {required && <span className="required-asterisk">*</span>}
        </label>
      )}

      <div className="autocomplete-field-wrapper">
        <input
          id={id}
          type="text"
          className="autocomplete-input bg-transparent!"
          value={isOpen ? search : selectedOption?.label ?? ""}
          onChange={handleInputChange}
          onFocus={handleFocus}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          name={id ? `${id}-autocomplete` : undefined}
        />

        <div className="autocomplete-icons">
          {(isOpen ? search : selectedOption?.label) && (
            <button
              type="button"
              className="autocomplete-clear-btn"
              onMouseDown={handleClear}
              aria-label="Limpiar selección"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
              >
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          )}

          <button
            type="button"
            className="autocomplete-arrow-btn"
            onMouseDown={(e) => {
              e.preventDefault();
              setIsOpen((current) => {
                if (!current) setSearch(selectedOption?.label ?? "");
                return !current;
              });
            }}
            aria-label={isOpen ? "Cerrar opciones" : "Mostrar opciones"}
          >
            <svg
              width="12"
              height="8"
              viewBox="0 0 10 6"
              fill="none"
              style={{
                transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 0.2s ease",
              }}
            >
              <path
                d="M1 1L5 5L9 1"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      </div>

      {isOpen && (
        <ul className="autocomplete-dropdown" role="listbox">
          {filteredOptions.length > 0 ? (
            filteredOptions.map((opt) => {
              const isSelected = String(opt.value) === String(value);
              return (
                <li
                  key={opt.value}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleSelectOption(opt);
                  }}
                  className={`autocomplete-item ${isSelected ? "selected" : ""}`}
                  role="option"
                  aria-selected={isSelected}
                >
                  <div className="autocomplete-item-text">
                    <strong>{opt.label}</strong>
                    {opt.description && <small>{opt.description}</small>}
                  </div>
                  {isSelected && (
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      className="autocomplete-check-icon"
                    >
                      <polyline points="20 6 9 17 4 12"></polyline>
                    </svg>
                  )}
                </li>
              );
            })
          ) : (
            <li className="autocomplete-no-results">
              No se encontraron resultados
            </li>
          )}
        </ul>
      )}

      {error && <p className="field-error">{error}</p>}
    </div>
  );
}
