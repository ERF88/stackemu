import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { expect, it } from "vitest";
import { problemResponse } from "@/test/handlers";
import { server } from "@/test/server";
import { renderWithProviders } from "@/testing/render";
import { kafkaKeys } from "../api";
import { kafkaFixtures, kafkaHandlers } from "../mocks";
import { GroupPage } from "./GroupPage";

const base = "/api/v1/services/kafka/groups";
const empty = (group: string) => kafkaFixtures.groupDetails(group, { state: "Empty", members: [] });

it("showsMembersAndLagPerPartition", async () => {
  server.use(...kafkaHandlers);
  renderWithProviders(<GroupPage group="billing" />);

  expect(await screen.findByText("Stable")).toBeInTheDocument();
  expect(screen.getByText("Total lag").nextSibling).toHaveTextContent("5");
  const [members, offsets] = screen.getAllByRole("table");
  const memberRows = within(members as HTMLElement).getAllByRole("row");
  expect(memberRows).toHaveLength(3);
  expect(memberRows[1]).toHaveTextContent("billing-1");
  expect(memberRows[1]).toHaveTextContent("/10.0.0.5");
  expect(memberRows[1]).toHaveTextContent("orders-0, orders-1");
  const offsetRows = within(offsets as HTMLElement).getAllByRole("row");
  expect(offsetRows).toHaveLength(4);
  expect(offsetRows[2]).toHaveTextContent("35");
  expect(offsetRows[2]).toHaveTextContent("5");
  expect(within(offsetRows[2] as HTMLElement).getByText("5")).toHaveAttribute("data-lagging", "true");
  expect(
    within(offsetRows[1] as HTMLElement)
      .getAllByText("0")
      .at(-1),
  ).not.toHaveAttribute("data-lagging");
});

it("resetsATopicToEarliestAfterTypingTheGroup", async () => {
  const bodies: unknown[] = [];
  server.use(
    http.get(`${base}/billing`, () => HttpResponse.json(empty("billing"))),
    http.post(`${base}/billing/offsets/reset`, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(empty("billing"));
    }),
  );
  renderWithProviders(<GroupPage group="billing" />);

  fireEvent.click(await screen.findByRole("button", { name: "Reset offsets" }));
  const dialog = within(await screen.findByRole("dialog"));
  expect(dialog.getByLabelText("Earliest")).toBeChecked();
  const confirm = dialog.getByRole("button", { name: "Reset offsets" });
  expect(confirm).toBeDisabled();
  fireEvent.change(dialog.getByLabelText("Type billing to confirm"), { target: { value: "billing" } });
  fireEvent.click(confirm);

  await waitFor(() => expect(bodies).toEqual([{ topic: "orders", to: "earliest" }]));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

it("resetsToATimeInEpochMilliseconds", async () => {
  const bodies: unknown[] = [];
  server.use(
    http.get(`${base}/billing`, () => HttpResponse.json(empty("billing"))),
    http.post(`${base}/billing/offsets/reset`, async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(empty("billing"));
    }),
  );
  renderWithProviders(<GroupPage group="billing" />);

  fireEvent.click(await screen.findByRole("button", { name: "Reset offsets" }));
  const dialog = within(await screen.findByRole("dialog"));
  fireEvent.click(dialog.getByLabelText("A time"));
  const confirm = dialog.getByRole("button", { name: "Reset offsets" });
  fireEvent.change(dialog.getByLabelText("Type billing to confirm"), { target: { value: "billing" } });
  expect(confirm).toBeDisabled(); // no time chosen yet
  fireEvent.change(dialog.getByLabelText("Time"), { target: { value: "2026-12-09T10:00" } });
  fireEvent.click(confirm);

  await waitFor(() => expect(bodies).toHaveLength(1));
  const { timestamp, ...rest } = bodies[0] as { timestamp: number };
  expect(rest).toEqual({ topic: "orders", to: "timestamp" });
  // the picker shows local time: 10:00 on 9 Dec where the browser is
  const at = new Date(timestamp);
  expect([at.getFullYear(), at.getMonth(), at.getDate(), at.getHours(), at.getMinutes()]).toEqual([
    2026, 11, 9, 10, 0,
  ]);
});

it("resetIsDisabledWhileTheGroupHasMembers", async () => {
  server.use(...kafkaHandlers);
  renderWithProviders(<GroupPage group="billing" />);

  const button = await screen.findByRole("button", { name: "Reset offsets" });

  expect(button).toBeDisabled();
  expect(button).toHaveAccessibleDescription("Stop the group's consumers to reset its offsets");
});

it("showsTheConflictFromTheServer", async () => {
  server.use(
    http.get(`${base}/billing`, () => HttpResponse.json(empty("billing"))),
    http.post(`${base}/billing/offsets/reset`, () =>
      problemResponse(409, "conflict", "Stop the group's consumers before resetting its offsets"),
    ),
  );
  renderWithProviders(<GroupPage group="billing" />);

  fireEvent.click(await screen.findByRole("button", { name: "Reset offsets" }));
  const dialog = within(await screen.findByRole("dialog"));
  fireEvent.change(dialog.getByLabelText("Type billing to confirm"), { target: { value: "billing" } });
  fireEvent.click(dialog.getByRole("button", { name: "Reset offsets" }));

  expect(await dialog.findByRole("alert")).toHaveTextContent(
    "Stop the group's consumers before resetting its offsets",
  );
  expect(screen.getByRole("dialog")).toBeInTheDocument();
});

it("resettingRefreshesTheGroupAndTheTopic", async () => {
  let groupReads = 0;
  let topicReads = 0;
  server.use(
    http.get(`${base}/billing`, () => {
      groupReads++;
      return HttpResponse.json(empty("billing"));
    }),
    http.get("/api/v1/services/kafka/topics/orders", () => {
      topicReads++;
      return HttpResponse.json(kafkaFixtures.topicDetails("orders"));
    }),
    http.post(`${base}/billing/offsets/reset`, () => HttpResponse.json(empty("billing"))),
  );
  const { queryClient } = renderWithProviders(<GroupPage group="billing" />);
  await queryClient.prefetchQuery({
    queryKey: kafkaKeys.topic("orders"),
    queryFn: () => fetch("/api/v1/services/kafka/topics/orders").then((r) => r.json()),
  });
  fireEvent.click(await screen.findByRole("button", { name: "Reset offsets" }));
  const dialog = within(await screen.findByRole("dialog"));
  fireEvent.change(dialog.getByLabelText("Type billing to confirm"), { target: { value: "billing" } });
  const before = groupReads;

  fireEvent.click(dialog.getByRole("button", { name: "Reset offsets" }));

  await waitFor(() => expect(groupReads).toBe(before + 1));
  expect(queryClient.getQueryState(kafkaKeys.topic("orders"))?.isInvalidated).toBe(true);
  expect(topicReads).toBe(1);
});

it("reopeningTheResetDialogDropsTheLastError", async () => {
  server.use(
    http.get(`${base}/billing`, () => HttpResponse.json(empty("billing"))),
    http.post(`${base}/billing/offsets/reset`, () => problemResponse(409, "conflict", "The group is busy")),
  );
  renderWithProviders(<GroupPage group="billing" />);
  fireEvent.click(await screen.findByRole("button", { name: "Reset offsets" }));
  let dialog = within(await screen.findByRole("dialog"));
  fireEvent.change(dialog.getByLabelText("Type billing to confirm"), { target: { value: "billing" } });
  fireEvent.click(dialog.getByRole("button", { name: "Reset offsets" }));
  expect(await dialog.findByRole("alert")).toHaveTextContent("The group is busy");

  fireEvent.click(dialog.getByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  fireEvent.click(screen.getByRole("button", { name: "Reset offsets" }));
  dialog = within(await screen.findByRole("dialog"));

  expect(dialog.queryByRole("alert")).not.toBeInTheDocument();
});

it("theResetDialogStaysOpenWhenAMemberJoins", async () => {
  let members = false;
  server.use(
    http.get(`${base}/billing`, () =>
      HttpResponse.json(members ? kafkaFixtures.groupDetails("billing") : empty("billing")),
    ),
  );
  const { queryClient } = renderWithProviders(<GroupPage group="billing" />);
  fireEvent.click(await screen.findByRole("button", { name: "Reset offsets" }));
  const dialog = within(await screen.findByRole("dialog"));
  fireEvent.change(dialog.getByLabelText("Type billing to confirm"), { target: { value: "billing" } });

  members = true;
  await queryClient.invalidateQueries({ queryKey: kafkaKeys.group("billing") });

  expect(await dialog.findByRole("alert")).toHaveTextContent(
    "Stop the group's consumers to reset its offsets",
  );
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(dialog.getByRole("button", { name: "Reset offsets" })).toBeDisabled();
});

it("namesTheGroupStateInTheUserLanguage", async () => {
  server.use(
    http.get(`${base}/billing`, () =>
      HttpResponse.json(kafkaFixtures.groupDetails("billing", { state: "PreparingRebalance" })),
    ),
    ...kafkaHandlers,
  );
  renderWithProviders(<GroupPage group="billing" />);

  expect(await screen.findByText("Preparing rebalance")).toBeInTheDocument();
});

it("showsAnUnknownGroupStateAsKafkaNamesIt", async () => {
  server.use(
    http.get(`${base}/billing`, () =>
      HttpResponse.json(kafkaFixtures.groupDetails("billing", { state: "Brewing" })),
    ),
    ...kafkaHandlers,
  );
  renderWithProviders(<GroupPage group="billing" />);

  expect(await screen.findByText("Brewing")).toBeInTheDocument();
});
