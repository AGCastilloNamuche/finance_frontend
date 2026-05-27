import {
  IconAlertTriangle,
  IconCalendar,
  IconCash,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconCopy,
  IconCreditCard,
  IconDeviceDesktop,
  IconDeviceFloppy,
  IconHome,
  IconLogout,
  IconMoon,
  IconPencil,
  IconPigMoney,
  IconPlus,
  IconReceipt,
  IconReceipt2,
  IconSettings,
  IconSun,
  IconSunMoon,
  IconTarget,
  IconTrash,
  IconUser,
  IconWallet,
  IconX,
} from "@tabler/icons-react";

const icons = {
  "alert-triangle": IconAlertTriangle,
  calendar: IconCalendar,
  cash: IconCash,
  "chevron-down": IconChevronDown,
  "chevron-left": IconChevronLeft,
  "chevron-right": IconChevronRight,
  copy: IconCopy,
  "credit-card": IconCreditCard,
  "device-desktop": IconDeviceDesktop,
  "device-floppy": IconDeviceFloppy,
  home: IconHome,
  logout: IconLogout,
  moon: IconMoon,
  pencil: IconPencil,
  "pig-money": IconPigMoney,
  plus: IconPlus,
  receipt: IconReceipt,
  "receipt-2": IconReceipt2,
  settings: IconSettings,
  sun: IconSun,
  "sun-moon": IconSunMoon,
  target: IconTarget,
  trash: IconTrash,
  user: IconUser,
  wallet: IconWallet,
  x: IconX,
} as const;

export type TablerIconName = keyof typeof icons;

type TablerIconProps = {
  className?: string;
  name: TablerIconName;
  size?: number;
  stroke?: number;
};

export default function TablerIcon({
  className,
  name,
  size = 22,
  stroke = 1.8,
}: TablerIconProps) {
  const Icon = icons[name];

  return (
    <Icon
      aria-hidden="true"
      className={`tabler-icon${className ? ` ${className}` : ""}`}
      focusable="false"
      size={size}
      stroke={stroke}
    />
  );
}
