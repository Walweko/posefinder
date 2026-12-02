export function initMedia(signal) {
  function bind(type, { inputId, previewId, placeholderId, statusId, buttonId }) {
    const input = document.getElementById(inputId);
    const preview = document.getElementById(previewId);
    const placeholder = document.getElementById(placeholderId);
    const status = document.getElementById(statusId);
    const button = document.getElementById(buttonId);
    const disclosure = input.closest("details");
    const remove = document.getElementById(type === "image" ? "removeImageBtn" : "removeVideoBtn");
    let file = null;
    let objectUrl = null;
    let busy = false;
    let available = type === "image";

    function releaseUrl() {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = null;
    }

    function syncButton() {
      remove.disabled = !file;
      button.disabled = !file || !available || busy;
    }

    input.addEventListener("change", () => {
      const nextFile = input.files?.[0];
      if (!nextFile) return;
      file = nextFile;
      disclosure.open = true;
      releaseUrl();
      objectUrl = URL.createObjectURL(file);
      preview.src = objectUrl;
      preview.style.display = "block";
      placeholder.style.display = "none";
      status.textContent = file.name;
      syncButton();
      window.dispatchEvent(new CustomEvent("pose-media-loaded", {
        detail: { type, file, element: preview }
      }));
    }, { signal });

    remove.addEventListener("click", () => {
      if (type === "video") preview.pause();
      file = null;
      input.value = "";
      releaseUrl();
      preview.removeAttribute("src");
      preview.style.display = "none";
      placeholder.style.display = "";
      if (type === "video") preview.load();
      status.textContent = type === "image" ? "Sin fotografía cargada" : "Sin video cargado";
      syncButton();
      window.dispatchEvent(new CustomEvent("pose-media-removed", { detail: { type } }));
    }, { signal });

    signal.addEventListener("abort", () => {
      if (type === "video") preview.pause();
      releaseUrl();
      file = null;
      preview.removeAttribute("src");
      if (type === "video") preview.load();
    }, { once: true });

    return {
      button,
      get file() { return file; },
      setAvailable(value) { available = value; syncButton(); },
      setBusy(value) { busy = value; syncButton(); },
      setStatus(text) { status.textContent = text; },
      showAnnotation(source) {
        releaseUrl();
        preview.src = source;
      },
      seek(seconds) {
        disclosure.open = true;
        preview.currentTime = seconds;
        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
        preview.scrollIntoView({ behavior: reducedMotion.matches ? "instant" : "smooth", block: "nearest" });
      }
    };
  }

  return {
    image: bind("image", {
      inputId: "imageFileInput", previewId: "uploadedImgPreview", placeholderId: "imgPlaceholder",
      statusId: "imgStatusText", buttonId: "imageSearchBtn"
    }),
    video: bind("video", {
      inputId: "videoFileInput", previewId: "uploadedVideoPreview", placeholderId: "vidPlaceholder",
      statusId: "videoStatusText", buttonId: "videoSearchBtn"
    })
  };
}
