"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="id">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#FAF7F2",
          color: "#3D2B1F",
          fontFamily: "system-ui, -apple-system, sans-serif",
          padding: "16px",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "420px",
            backgroundColor: "#FFFFFF",
            border: "1px solid #DDD8D0",
            borderRadius: "16px",
            padding: "32px",
            textAlign: "center",
          }}
        >
          <h1 style={{ fontSize: "22px", margin: "0 0 8px" }}>
            Situs Sedang Bermasalah
          </h1>
          <p style={{ fontSize: "14px", color: "#6B6560", lineHeight: 1.6, margin: "0 0 20px" }}>
            Mohon maaf atas ketidaknyamanannya. Silakan muat ulang halaman ini.
          </p>
          {error.digest && (
            <p style={{ fontSize: "12px", color: "#A89880", fontFamily: "monospace", margin: "0 0 20px" }}>
              Kode: {error.digest}
            </p>
          )}
          <button
            type="button"
            onClick={() => reset()}
            style={{
              padding: "10px 20px",
              borderRadius: "8px",
              border: "none",
              backgroundColor: "#B8960C",
              color: "#FFFFFF",
              fontWeight: 700,
              fontSize: "14px",
              cursor: "pointer",
            }}
          >
            Muat Ulang
          </button>
        </div>
      </body>
    </html>
  );
}
