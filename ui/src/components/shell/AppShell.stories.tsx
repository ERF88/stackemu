import type { Meta, StoryObj } from "@storybook/react-vite";
import { House } from "lucide-react";
import { AppShell } from "./AppShell";
import { ServiceRail } from "./ServiceRail";

const meta = {
  component: AppShell,
  args: {
    rail: <ServiceRail items={[{ id: "home", label: "Overview", href: "/", icon: House }]} current="home" />,
    children: <h1 className="p-6 font-semibold text-xl">Overview</h1>,
  },
} satisfies Meta<typeof AppShell>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Dark: Story = { globals: { theme: "dark" } };
