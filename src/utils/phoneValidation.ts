import { isValidPhoneNumber } from "libphonenumber-js/min";
import { requiredFieldMessage } from "./formValidation";

export function getPhoneFieldError(value: string) {
  const trimmedValue = value.trim();

  if (!trimmedValue) {
    return requiredFieldMessage;
  }

  return isValidPhoneNumber(trimmedValue)
    ? ""
    : "Ingresa un número telefónico válido para el país seleccionado.";
}
