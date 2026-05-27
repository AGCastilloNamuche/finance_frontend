export const requiredFieldMessage = "Este campo es obligatorio.";
export const invalidEmailMessage = "Ingresa un correo electrónico válido.";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function getRequiredFieldError(value: string) {
  return value.trim() ? "" : requiredFieldMessage;
}

export function getEmailFieldError(value: string) {
  const trimmedValue = value.trim();

  if (!trimmedValue) {
    return requiredFieldMessage;
  }

  return emailPattern.test(trimmedValue) ? "" : invalidEmailMessage;
}
