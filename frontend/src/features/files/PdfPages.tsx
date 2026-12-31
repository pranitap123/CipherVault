import { useEffect, useRef, useState } from "react";
import * as pdfjs from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { Spinner } from "../../components/ui";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const MAX_PAGES = 20;

/** Draws a PDF itself, because phones can't show one inside a page. */
export default function PdfPages({ blob, name }: { blob: Blob; name: string }) {
  const container = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "done" | "error">("loading");
  const [hiddenPages, setHiddenPages] = useState(0);

  useEffect(() => {
    let current = true;
    let task: pdfjs.PDFDocumentLoadingTask | undefined;
    const draw = async () => {
      task = pdfjs.getDocument({ data: await blob.arrayBuffer() });
      const pdf = await task.promise;
      const target = container.current;
      if (!current || !target) return;
      target.replaceChildren();
      setHiddenPages(Math.max(0, pdf.numPages - MAX_PAGES));
      for (let number = 1; number <= Math.min(pdf.numPages, MAX_PAGES); number++) {
        const page = await pdf.getPage(number);
        if (!current) return;
        const scale = (target.clientWidth * Math.min(devicePixelRatio, 2)) / page.getViewport({ scale: 1 }).width;
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.className = "mb-3 w-full border border-line";
        canvas.setAttribute("role", "img");
        canvas.setAttribute("aria-label", `${name}, page ${number}`);
        target.append(canvas);
        await page.render({ canvas, viewport }).promise;
        if (current) setStatus("done");
      }
    };
    draw().catch(() => { if (current) setStatus("error"); });
    return () => {
      current = false;
      void task?.destroy();
    };
  }, [blob, name]);

  return (
    <>
      {status === "loading" && <div className="grid h-40 place-items-center text-ink-muted"><Spinner /></div>}
      {status === "error" && <p className="text-danger" role="alert">This PDF can't be shown here. Download it instead.</p>}
      <div ref={container} />
      {hiddenPages > 0 && <p className="text-ink-muted">Download the file to see the other {hiddenPages} pages.</p>}
    </>
  );
}
