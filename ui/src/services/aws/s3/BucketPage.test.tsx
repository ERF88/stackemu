import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { expect, it } from "vitest";
import { server } from "@/test/server";
import { renderWithProviders } from "@/testing/render";
import { awsHandlers, problemResponse } from "../mocks";
import { BucketPage } from "./BucketPage";
import { CreateBucketDialog } from "./CreateBucketDialog";

const base = "/api/v1/services/aws/s3/buckets";
const modified = "2026-12-03T10:00:00Z";
const summary = (key: string, size = 1) => ({ key, size, lastModified: modified, etag: '"e"' });
const details = (key: string, size: number, contentType?: string) => ({
  key,
  size,
  contentType,
  lastModified: modified,
  etag: '"abc"',
  metadata: {},
});
const searchOf = (href: string | null) => new URL(href ?? "", "http://console").searchParams;

const listing = () =>
  http.get(`${base}/uploads/objects`, ({ request }) => {
    const prefix = new URL(request.url).searchParams.get("prefix") ?? "";
    return HttpResponse.json(
      prefix === "docs/"
        ? { prefixes: [], objects: [summary("docs/a.txt", 5)] }
        : { prefixes: ["docs/"], objects: [summary("readme.md", 2048)] },
    );
  });

const openObject = (key: string, size: number, contentType: string | undefined, content = "") => {
  server.use(
    listing(),
    http.get(`${base}/uploads/objects/metadata`, () => HttpResponse.json(details(key, size, contentType))),
    http.get(`${base}/uploads/objects/content`, () => new HttpResponse(content)),
  );
  renderWithProviders(<BucketPage bucket="uploads" prefix="" objectKey={key} />);
};

it("navigatesIntoFolders", async () => {
  server.use(listing());
  renderWithProviders(<BucketPage bucket="uploads" prefix="" />);

  const folder = await screen.findByRole("link", { name: "docs/" });
  expect(folder.getAttribute("href")).toContain("/services/aws/s3/uploads");
  expect(searchOf(folder.getAttribute("href")).get("prefix")).toBe("docs/");
  const rows = screen.getAllByRole("row").map((row) => row.textContent);
  expect(rows[1]).toContain("docs/");
  expect(rows[2]).toContain("readme.md");
  expect(rows[2]).toContain("2 KiB");
});

it("shows the prefix as a breadcrumb and lists only its contents", async () => {
  server.use(listing());
  renderWithProviders(<BucketPage bucket="uploads" prefix="docs/" />);

  expect(await screen.findByRole("link", { name: "a.txt" })).toBeInTheDocument();
  const crumbs = within(screen.getByRole("navigation", { name: "Breadcrumb" }));
  expect(crumbs.getByRole("link", { name: "uploads" })).toBeInTheDocument();
  expect(crumbs.getByText("docs")).toHaveAttribute("aria-current", "page");
});

it("loads more with the next token", async () => {
  const tokens: (string | null)[] = [];
  server.use(
    http.get(`${base}/uploads/objects`, ({ request }) => {
      const token = new URL(request.url).searchParams.get("token");
      tokens.push(token);
      return HttpResponse.json(
        token
          ? { prefixes: [], objects: [summary("b.txt")] }
          : { prefixes: [], objects: [summary("a.txt")], nextToken: "t2" },
      );
    }),
  );
  renderWithProviders(<BucketPage bucket="uploads" prefix="" />);

  fireEvent.click(await screen.findByRole("button", { name: "Load more" }));

  expect(await screen.findByRole("link", { name: "b.txt" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "a.txt" })).toBeInTheDocument();
  expect(tokens).toEqual([null, "t2"]);
  expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
});

it("uploadsAFileIntoTheCurrentPrefix", async () => {
  const puts: { key: string | null; type: string | null; body: string }[] = [];
  server.use(
    listing(),
    http.put(`${base}/uploads/objects`, async ({ request }) => {
      puts.push({
        key: new URL(request.url).searchParams.get("key"),
        type: request.headers.get("Content-Type"),
        body: await request.text(),
      });
      return new HttpResponse(null, { status: 204 });
    }),
  );
  renderWithProviders(<BucketPage bucket="uploads" prefix="docs/" />);
  await screen.findByRole("link", { name: "a.txt" });

  const file = new File(["hello"], "new.txt", { type: "text/plain" });
  fireEvent.change(screen.getByLabelText("Upload files"), { target: { files: [file] } });

  await waitFor(() => expect(puts).toEqual([{ key: "docs/new.txt", type: "text/plain", body: "hello" }]));
});

it("uploads a file without a type as octet-stream", async () => {
  const types: (string | null)[] = [];
  server.use(
    listing(),
    http.put(`${base}/uploads/objects`, ({ request }) => {
      types.push(request.headers.get("Content-Type"));
      return new HttpResponse(null, { status: 204 });
    }),
  );
  renderWithProviders(<BucketPage bucket="uploads" prefix="" />);
  await screen.findByRole("link", { name: "readme.md" });

  fireEvent.change(screen.getByLabelText("Upload files"), { target: { files: [new File(["x"], "blob")] } });

  await waitFor(() => expect(types).toEqual(["application/octet-stream"]));
});

it("sends keys with spaces, plus, percent, question mark, hash and unicode intact", async () => {
  const key = "docs/my file+1 %20?#é.txt";
  const seen: (string | null)[] = [];
  const record = (request: Request) => seen.push(new URL(request.url).searchParams.get("key"));
  server.use(
    listing(),
    http.get(`${base}/uploads/objects/metadata`, ({ request }) => {
      record(request);
      return HttpResponse.json(details(key, 3, "text/plain"));
    }),
    http.get(`${base}/uploads/objects/content`, ({ request }) => {
      record(request);
      return new HttpResponse("abc");
    }),
    http.delete(`${base}/uploads/objects`, ({ request }) => {
      record(request);
      return new HttpResponse(null, { status: 204 });
    }),
  );
  renderWithProviders(<BucketPage bucket="uploads" prefix="" objectKey={key} />);

  await screen.findByText("abc");
  const download = screen.getByRole("link", { name: "Download" });
  expect(download).toHaveAttribute("download");
  expect(searchOf(download.getAttribute("href")).get("key")).toBe(key);
  expect(searchOf(download.getAttribute("href")).get("download")).toBe("true");

  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete" }));

  await waitFor(() => expect(seen).toHaveLength(3));
  expect(seen).toEqual([key, key, key]);
});

it("previewsJsonPretty", async () => {
  openObject("data.json", 17, "application/json", '{"a":1,"b":[1,2]}');

  const preview = await screen.findByText(/"a": 1/);
  expect(preview.textContent).toBe('{\n  "a": 1,\n  "b": [\n    1,\n    2\n  ]\n}');
});

it("previews text by extension when the type is generic", async () => {
  openObject("notes.md", 5, "application/octet-stream", "# hi");
  expect(await screen.findByText("# hi")).toBeInTheDocument();
});

it("showsNoPreviewForBinary", async () => {
  openObject("archive.zip", 100, "application/zip");

  expect(await screen.findByText("No preview")).toBeInTheDocument();
  expect(screen.getByText("application/zip")).toBeInTheDocument();
});

it("shows no preview for text over 1 MiB", async () => {
  openObject("big.log", 1024 * 1024 + 1, "text/plain");
  expect(await screen.findByText("No preview")).toBeInTheDocument();
});

it("previews images with the content URL", async () => {
  openObject("pic.png", 10, "image/png");

  const image = await screen.findByRole("img", { name: "pic.png" });
  expect(searchOf(image.getAttribute("src")).get("key")).toBe("pic.png");
  expect(image.getAttribute("src")).toContain("/objects/content");
});

it("deleteBucketNeedsItsName", async () => {
  let deleted = false;
  server.use(
    listing(),
    http.delete(`${base}/uploads`, () => {
      deleted = true;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  renderWithProviders(<BucketPage bucket="uploads" prefix="" />);
  await screen.findByRole("link", { name: "docs/" });

  fireEvent.click(screen.getByRole("button", { name: "Delete bucket" }));
  const dialog = within(await screen.findByRole("dialog"));
  const confirm = dialog.getByRole("button", { name: "Delete bucket" });
  expect(confirm).toBeDisabled();
  fireEvent.change(dialog.getByLabelText("Type uploads to confirm"), { target: { value: "uploads" } });
  expect(confirm).toBeEnabled();
  fireEvent.click(confirm);

  await waitFor(() => expect(deleted).toBe(true));
});

it("bucketNotEmptyExplainsWhy", async () => {
  server.use(
    listing(),
    http.delete(`${base}/uploads`, () => problemResponse(409, "conflict", "BucketNotEmpty")),
  );
  renderWithProviders(<BucketPage bucket="uploads" prefix="" />);
  await screen.findByRole("link", { name: "docs/" });

  fireEvent.click(screen.getByRole("button", { name: "Delete bucket" }));
  const dialog = within(await screen.findByRole("dialog"));
  fireEvent.change(dialog.getByLabelText("Type uploads to confirm"), { target: { value: "uploads" } });
  fireEvent.click(dialog.getByRole("button", { name: "Delete bucket" }));

  expect(await dialog.findByRole("alert")).toHaveTextContent("Empty the bucket first");
});

it("creates a bucket by name", async () => {
  const created: { body: unknown; type: string | null }[] = [];
  server.use(
    ...awsHandlers,
    http.post(base, async ({ request }) => {
      created.push({ body: await request.json(), type: request.headers.get("Content-Type") });
      return HttpResponse.json({ name: "reports", createdAt: "2026-12-08T10:00:00Z" }, { status: 201 });
    }),
  );
  renderWithProviders(<CreateBucketDialog open onOpenChange={() => {}} />);

  fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "reports" } });
  fireEvent.click(screen.getByRole("button", { name: "Create" }));

  await waitFor(() => expect(created).toEqual([{ body: { name: "reports" }, type: "application/json" }]));
});

it("shows why a bucket could not be created", async () => {
  server.use(http.post(base, () => problemResponse(400, "invalid-request", "Bucket name is invalid")));
  renderWithProviders(<CreateBucketDialog open onOpenChange={() => {}} />);

  fireEvent.change(await screen.findByLabelText("Name"), { target: { value: "X" } });
  fireEvent.click(screen.getByRole("button", { name: "Create" }));

  expect(await screen.findByRole("alert")).toHaveTextContent("Bucket name is invalid");
});
