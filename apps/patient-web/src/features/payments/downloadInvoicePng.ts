const CAPTURE_SCALE = 2;
const BACKGROUND_COLOR = "#ffffff";
const HTML_NAMESPACE = "http://www.w3.org/1999/xhtml";
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

function waitForImage(image: HTMLImageElement): Promise<void> {
  if (!image.getAttribute("src") && !image.getAttribute("srcset")) {
    return Promise.resolve();
  }
  if (image.complete) {
    return image.naturalWidth > 0
      ? Promise.resolve()
      : Promise.reject(new Error("Không thể tải ảnh trong hóa đơn."));
  }

  return new Promise((resolve, reject) => {
    const handleLoad = () => {
      cleanup();
      if (image.naturalWidth > 0) resolve();
      else reject(new Error("Không thể tải ảnh trong hóa đơn."));
    };
    const handleError = () => {
      cleanup();
      reject(new Error("Không thể tải ảnh trong hóa đơn."));
    };
    const cleanup = () => {
      image.removeEventListener("load", handleLoad);
      image.removeEventListener("error", handleError);
    };

    image.addEventListener("load", handleLoad, { once: true });
    image.addEventListener("error", handleError, { once: true });
  });
}

function copyComputedStyles(source: Element, target: Element): void {
  const computedStyle = window.getComputedStyle(source);
  const targetStyle = (target as HTMLElement | SVGElement).style;

  for (let index = 0; index < computedStyle.length; index += 1) {
    const property = computedStyle.item(index);
    targetStyle.setProperty(
      property,
      computedStyle.getPropertyValue(property),
      computedStyle.getPropertyPriority(property),
    );
  }

  const sourceChildren = source.children;
  const targetChildren = target.children;
  for (let index = 0; index < sourceChildren.length; index += 1) {
    const sourceChild = sourceChildren.item(index);
    const targetChild = targetChildren.item(index);
    if (sourceChild && targetChild) copyComputedStyles(sourceChild, targetChild);
  }
}

function loadImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Không thể kết xuất hóa đơn thành ảnh."));
    image.src = source;
  });
}

export async function downloadInvoicePng(
  element: HTMLElement,
  invoiceCode: string,
): Promise<void> {
  await document.fonts.ready;
  await Promise.all(Array.from(element.querySelectorAll("img"), waitForImage));

  const bounds = element.getBoundingClientRect();
  const width = Math.ceil(Math.max(bounds.width, element.scrollWidth));
  const height = Math.ceil(Math.max(bounds.height, element.scrollHeight));
  if (width <= 0 || height <= 0) {
    throw new Error("Không tìm thấy nội dung hóa đơn để tải.");
  }

  const clone = element.cloneNode(true) as HTMLElement;
  copyComputedStyles(element, clone);
  clone.setAttribute("xmlns", HTML_NAMESPACE);
  clone.style.backgroundColor = BACKGROUND_COLOR;
  clone.style.width = `${width}px`;
  clone.style.height = `${height}px`;
  const sourceImages = element.querySelectorAll("img");
  const clonedImages = clone.querySelectorAll("img");
  for (let index = 0; index < sourceImages.length; index += 1) {
    const sourceImage = sourceImages.item(index);
    const clonedImage = clonedImages.item(index);
    if (sourceImage && clonedImage) {
      clonedImage.removeAttribute("srcset");
      clonedImage.setAttribute("src", sourceImage.currentSrc || sourceImage.src);
    }
  }

  const svg = [
    `<svg xmlns="${SVG_NAMESPACE}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<foreignObject width="100%" height="100%">`,
    new XMLSerializer().serializeToString(clone),
    "</foreignObject></svg>",
  ].join("");
  const objectUrl = URL.createObjectURL(
    new Blob([svg], { type: "image/svg+xml;charset=utf-8" }),
  );

  try {
    const sourceImage = await loadImage(objectUrl);
    const canvas = document.createElement("canvas");
    canvas.width = width * CAPTURE_SCALE;
    canvas.height = height * CAPTURE_SCALE;

    const context = canvas.getContext("2d");
    if (!context) throw new Error("Trình duyệt không thể tạo ảnh hóa đơn.");

    context.fillStyle = BACKGROUND_COLOR;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.scale(CAPTURE_SCALE, CAPTURE_SCALE);
    context.drawImage(sourceImage, 0, 0, width, height);

    const dataUrl = canvas.toDataURL("image/png");
    if (dataUrl === "data:,") {
      throw new Error("Hóa đơn quá lớn để kết xuất thành ảnh.");
    }

    const safeCode = invoiceCode.replace(/[^a-zA-Z0-9_-]+/g, "-");
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = `hoa-don-${safeCode}.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
