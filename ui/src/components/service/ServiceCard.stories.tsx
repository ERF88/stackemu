import type { Meta, StoryObj } from "@storybook/react-vite";
import { service, services } from "@/testing/fixtures";
import { ServiceCard } from "./ServiceCard";

const meta = { component: ServiceCard, args: { service: service() } } satisfies Meta<typeof ServiceCard>;
export default meta;
type Story = StoryObj<typeof meta>;

const Grid = () => (
  <div className="grid grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-4">
    {services.map((item) => (
      <ServiceCard key={item.id} service={item} />
    ))}
  </div>
);

export const Ready: Story = {};
export const Starting: Story = { args: { service: services[1] } };
export const Failed: Story = { args: { service: services[2] } };
export const Degraded: Story = { args: { service: services[3] } };
export const LongName: Story = {
  args: {
    service: service({
      displayName: "A service with a remarkably long display name",
      image:
        "registry.example.com/team/very/long/image-name:1.2.3-with-a-suffix@sha256:9916d60eca5d599550e2c320230808fda342124ba550bb4ac4ea8591803262a0",
    }),
  },
};
export const Many: Story = { render: Grid };
export const ManyDark: Story = { render: Grid, globals: { theme: "dark" } };
