import {
  IconAlertTriangle,
  IconAt,
  IconCalendar,
  IconCash,
  IconChartPie,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconCopy,
  IconCreditCard,
  IconDeviceDesktop,
  IconDeviceFloppy,
  IconDotsVertical,
  IconEye,
  IconEyeOff,
  IconHome,
  IconKey,
  IconListDetails,
  IconLogout,
  IconMoon,
  IconMapPin,
  IconPencil,
  IconPigMoney,
  IconPlus,
  IconReceipt,
  IconReceipt2,
  IconSettings,
  IconSun,
  IconSunMoon,
  IconTarget,
  IconPhone,
  IconLock,
  IconTrendingUp,
  IconTrash,
  IconUser,
  IconWallet,
  IconX,
  IconBell,
  IconBuildingBank,
} from "@tabler/icons-react";

const icons = {
  "alert-triangle": IconAlertTriangle,
  at: IconAt,
  calendar: IconCalendar,
  cash: IconCash,
  "chart-pie": IconChartPie,
  "chevron-down": IconChevronDown,
  "chevron-left": IconChevronLeft,
  "chevron-right": IconChevronRight,
  copy: IconCopy,
  "credit-card": IconCreditCard,
  "device-desktop": IconDeviceDesktop,
  "device-floppy": IconDeviceFloppy,
  "dots-vertical": IconDotsVertical,
  eye: IconEye,
  "eye-off": IconEyeOff,
  home: IconHome,
  key: IconKey,
  "list-details": IconListDetails,
  logout: IconLogout,
  moon: IconMoon,
  "map-pin": IconMapPin,
  pencil: IconPencil,
  "pig-money": IconPigMoney,
  plus: IconPlus,
  receipt: IconReceipt,
  "receipt-2": IconReceipt2,
  settings: IconSettings,
  sun: IconSun,
  "sun-moon": IconSunMoon,
  target: IconTarget,
  phone: IconPhone,
  lock: IconLock,
  "trending-up": IconTrendingUp,
  trash: IconTrash,
  user: IconUser,
  wallet: IconWallet,
  x: IconX,
  bell: IconBell,
  "building-bank": IconBuildingBank,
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
