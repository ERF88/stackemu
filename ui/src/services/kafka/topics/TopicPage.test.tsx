import { EditorView } from "@codemirror/view";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { server } from "@/test/server";
import { renderWithProviders } from "@/testing/render";
import { kafkaFixtures, kafkaHandlers } from "../mocks";
import { CreateTopicDialog } from "./CreateTopicDialog";
import { TopicPage, type TopicTab } from "./TopicPage";

const base = "/api/v1/services/kafka/topics";

function Harness({ topic = "orders" }: { topic?: string }) {
  const [tab, setTab] = useState<TopicTab>("overview");
  return <TopicPage topic={topic} tab={tab} onTabChange={setTab} />;
}
const openTab = (name: string) => fireEvent.mouseDown(screen.getByRole("tab", { name }), { button: 0 });
/** Types into a CodeMirror editor, which jsdom cannot do through key events. */
const setEditor = (label: string, text: string) => {
  const view = EditorView.findFromDOM(screen.getByLabelText(label)) as EditorView;
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
};

afterEach(() => vi.useRealTimers());

it("showsMetricsAndPartitions", async () => {
  server.use(...kafkaHandlers);
  renderWithProviders(<Harness />);

  expect(await screen.findByText("3 partitions")).toBeInTheDocument();
  expect(screen.getByText("Messages", { selector: "span" }).nextSibling).toHaveTextContent("120");
  expect(screen.getByText("Total lag").nextSibling).toHaveTextContent("5");
  const rows = within(screen.getByRole("table")).getAllByRole("row");
  expect(rows).toHaveLength(4);
  expect(rows[1]).toHaveTextContent("0");
  expect(rows[1]).toHaveTextContent("40");

  openTab("Groups");
  expect(await screen.findByRole("link", { name: "billing" })).toHaveAttribute(
    "href",
    "/services/kafka/groups/billing",
  );
});

it("rateComesFromTheChangeInEndOffsets", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-09T10:00:00Z"));
  const ends = [
    [40, 30, 30],
    [60, 45, 45],
  ];
  let call = 0;
  server.use(
    http.get(`${base}/orders`, () => {
      const answer = ends[Math.min(call++, 1)] as number[];
      return HttpResponse.json(
        kafkaFixtures.topicDetails("orders", {
          partitions: answer.map((endOffset, partition) => ({
            partition,
            startOffset: 0,
            endOffset,
            leader: 1,
          })),
        }),
      );
    }),
  );
  const { queryClient } = renderWithProviders(<Harness />);
  await screen.findByText("3 partitions");

  vi.setSystemTime(new Date("2026-12-09T10:00:05Z"));
  await queryClient.invalidateQueries({ queryKey: ["kafka", "topics", "orders"] });

  expect(await screen.findByText("10/s")).toBeInTheDocument();
});

it("producesWithHeadersToAChosenPartition", async () => {
  const bodies: unknown[] = [];
  server.use(
    ...kafkaHandlers,
    http.post(`${base}/orders/messages`, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json({ partition: 2, offset: 7, timestamp: "2026-12-09T10:00:00Z" });
    }),
  );
  renderWithProviders(<Harness />);
  fireEvent.click(await screen.findByRole("button", { name: "Produce" }));
  const dialog = within(await screen.findByRole("dialog"));

  fireEvent.change(dialog.getByLabelText("Key"), { target: { value: "k1" } });
  setEditor("Value", '{"a":1}');
  fireEvent.click(dialog.getByRole("button", { name: "Add header" }));
  fireEvent.change(dialog.getByLabelText("Header key"), { target: { value: "trace" } });
  fireEvent.change(dialog.getByLabelText("Header value"), { target: { value: "abc" } });
  fireEvent.click(dialog.getByRole("button", { name: "Add header" })); // left blank, so skipped
  fireEvent.change(dialog.getByLabelText("Partition (optional)"), { target: { value: "2" } });
  fireEvent.click(dialog.getByRole("button", { name: "Send record" }));

  expect(await dialog.findByText("Produced to partition 2 at offset 7")).toBeInTheDocument();
  expect(bodies).toEqual([
    { key: "k1", value: '{"a":1}', headers: [{ key: "trace", value: "abc" }], partition: 2 },
  ]);
  expect(dialog.getByLabelText("Key")).toHaveValue("k1"); // the form stays for the next record
});

it("producingToAPartitionBeyondTheTopicIsRefused", async () => {
  server.use(...kafkaHandlers);
  renderWithProviders(<Harness />);
  fireEvent.click(await screen.findByRole("button", { name: "Produce" }));
  const dialog = within(await screen.findByRole("dialog"));

  fireEvent.change(dialog.getByLabelText("Partition (optional)"), { target: { value: "3" } });

  expect(dialog.getByRole("button", { name: "Send record" })).toBeDisabled();
});

it("configSavesOnlyChangedEditableKeys", async () => {
  const bodies: unknown[] = [];
  server.use(
    ...kafkaHandlers,
    http.patch(`${base}/orders/config`, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(kafkaFixtures.topicDetails("orders"));
    }),
  );
  renderWithProviders(<Harness />);
  await screen.findByText("3 partitions");
  openTab("Config");

  const save = await screen.findByRole("button", { name: "Save configuration" });
  expect(save).toBeDisabled();
  expect(screen.getByLabelText("retention.ms")).toHaveValue("86400000");
  expect(screen.queryByLabelText("segment.bytes")).toBeNull(); // shown, but not editable
  expect(screen.getByText("segment.bytes")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("retention.ms"), { target: { value: "3600000" } });
  fireEvent.change(screen.getByLabelText("cleanup.policy"), { target: { value: "delete" } }); // same as before
  fireEvent.click(save);

  expect(await screen.findByText("Configuration saved")).toBeInTheDocument();
  expect(bodies).toEqual([{ config: { "retention.ms": "3600000" } }]);
});

it("createTopicSendsRetentionInMilliseconds", async () => {
  const bodies: unknown[] = [];
  server.use(
    http.post(base, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json({ name: "events", partitions: 1, messages: 0 }, { status: 201 });
    }),
  );
  const onOpenChange = vi.fn();
  renderWithProviders(<CreateTopicDialog open onOpenChange={onOpenChange} />);

  const dialog = within(await screen.findByRole("dialog"));
  expect(dialog.getByLabelText("Partitions")).toHaveValue(1);
  fireEvent.change(dialog.getByLabelText("Name"), { target: { value: "events" } });
  fireEvent.change(dialog.getByLabelText("Retention (hours)"), { target: { value: "2" } });
  fireEvent.click(dialog.getByRole("button", { name: "Create" }));

  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  expect(bodies).toEqual([{ name: "events", partitions: 1, retentionMs: 7_200_000 }]);
});

it("deleteTopicNeedsItsName", async () => {
  let deleted = false;
  server.use(
    ...kafkaHandlers,
    http.delete(`${base}/orders`, () => {
      deleted = true;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  renderWithProviders(<Harness />);
  await screen.findByText("3 partitions");

  fireEvent.click(screen.getByRole("button", { name: "Delete topic" }));
  const dialog = within(await screen.findByRole("dialog"));
  const confirm = dialog.getByRole("button", { name: "Delete topic" });
  expect(confirm).toBeDisabled();
  fireEvent.change(dialog.getByLabelText("Type orders to confirm"), { target: { value: "orders" } });
  expect(confirm).toBeEnabled();
  fireEvent.click(confirm);

  await waitFor(() => expect(deleted).toBe(true));
});

it("producingRefreshesTheTopic", async () => {
  let reads = 0;
  server.use(
    http.get(`${base}/orders`, () => {
      reads++;
      return HttpResponse.json(kafkaFixtures.topicDetails("orders"));
    }),
    http.post(`${base}/orders/messages`, () =>
      HttpResponse.json({ partition: 0, offset: 40, timestamp: "2026-12-09T10:00:00Z" }),
    ),
  );
  renderWithProviders(<Harness />);
  fireEvent.click(await screen.findByRole("button", { name: "Produce" }));
  const dialog = within(await screen.findByRole("dialog"));
  expect(reads).toBe(1);

  fireEvent.click(dialog.getByRole("button", { name: "Send record" }));

  await dialog.findByText("Produced to partition 0 at offset 40");
  await waitFor(() => expect(reads).toBe(2)); // well before the 5 s poll
});

it("groupLinksEncodeTheGroupName", async () => {
  server.use(
    http.get(`${base}/orders`, () =>
      HttpResponse.json(kafkaFixtures.topicDetails("orders", { groups: [{ group: "a/b%c", lag: 1 }] })),
    ),
  );
  renderWithProviders(<Harness />);
  await screen.findByText("3 partitions");

  openTab("Groups");

  expect(await screen.findByRole("link", { name: "a/b%c" })).toHaveAttribute(
    "href",
    "/services/kafka/groups/a%2Fb%25c",
  );
});

it("anEmptyValueIsSentAsAnEmptyStringNotATombstone", async () => {
  const bodies: unknown[] = [];
  server.use(
    ...kafkaHandlers,
    http.post(`${base}/orders/messages`, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json({ partition: 0, offset: 1, timestamp: "2026-12-09T10:00:00Z" });
    }),
  );
  renderWithProviders(<Harness />);
  fireEvent.click(await screen.findByRole("button", { name: "Produce" }));
  const dialog = within(await screen.findByRole("dialog"));

  fireEvent.click(dialog.getByRole("button", { name: "Send record" }));

  await dialog.findByText("Produced to partition 0 at offset 1");
  expect(bodies).toEqual([{ value: "", headers: [] }]);
});

it("aTombstoneSendsNoValueAndLocksTheEditor", async () => {
  const bodies: unknown[] = [];
  server.use(
    ...kafkaHandlers,
    http.post(`${base}/orders/messages`, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json({ partition: 0, offset: 2, timestamp: "2026-12-09T10:00:00Z" });
    }),
  );
  renderWithProviders(<Harness />);
  fireEvent.click(await screen.findByRole("button", { name: "Produce" }));
  const dialog = within(await screen.findByRole("dialog"));
  fireEvent.change(dialog.getByLabelText("Key"), { target: { value: "k1" } });
  setEditor("Value", "kept aside");

  fireEvent.click(dialog.getByRole("checkbox", { name: "Null value (tombstone)" }));
  expect(dialog.getByLabelText("Value")).toHaveAttribute("contenteditable", "false");
  fireEvent.click(dialog.getByRole("button", { name: "Send record" }));

  await dialog.findByText("Produced to partition 0 at offset 2");
  expect(bodies).toEqual([{ key: "k1", headers: [] }]);
});
