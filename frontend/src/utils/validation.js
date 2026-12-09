export const MAC_ADDRESS_PATTERN =
  /^(?:(?:[0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}|(?:[0-9A-Fa-f]{2}-){5}[0-9A-Fa-f]{2}|[0-9A-Fa-f]{12})$/

export function isValidMacAddress(value) {
  return MAC_ADDRESS_PATTERN.test(value)
}
