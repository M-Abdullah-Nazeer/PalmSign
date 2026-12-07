
declare global {
  interface Window {
    cv: any;
  }
}

let cvPromise: Promise<any> | null = null;

export function loadOpenCV(): Promise<any> {
  if (typeof window === "undefined") {
    return Promise.reject(
      new Error("OpenCV can only run in the browser.")
    );
  }

  if (window.cv?.Mat) {
    return Promise.resolve(window.cv);
  }

  if (cvPromise) return cvPromise;

  cvPromise = new Promise((resolve, reject) => {
    console.log("Loading OpenCV script...");

    const script = document.createElement("script");
    script.src = "/opencv.js";
    script.async = true;

    const timeout = window.setTimeout(() => {
      reject(new Error("OpenCV initialization timed out."));
    }, 30000);

    script.onload = async () => {
      console.log("OpenCV script downloaded.");

      try {
        const cvModule = await window.cv;

        if (!cvModule?.Mat) {
          throw new Error(
            "OpenCV initialized, but cv.Mat is unavailable."
          );
        }

        console.log("OpenCV runtime initialized.");

        window.clearTimeout(timeout);
        resolve(cvModule);
      } catch (error) {
        window.clearTimeout(timeout);
        reject(error);
      }
    };

    script.onerror = () => {
      window.clearTimeout(timeout);
      reject(new Error("Failed to download /opencv.js."));
    };

    document.head.appendChild(script);
  }).catch((error) => {
    cvPromise = null;
    console.error("OpenCV loader error:", error);
    throw error;
  });

  return cvPromise;
}
