import { ImageResponse } from "next/og";

export const alt = "KaaryaMatch — Find the opportunities that match your career.";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "68px 76px",
          background:
            "radial-gradient(circle at 82% 18%, rgba(20,184,166,0.22), transparent 42%), radial-gradient(circle at 12% 88%, rgba(6,182,212,0.16), transparent 45%), #080c14",
          color: "#f2f6fb",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <svg
            width="64"
            height="64"
            viewBox="0 0 64 64"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <rect x="2" y="2" width="60" height="60" rx="16" fill="#0D9488" />
            <rect x="17" y="15" width="8.5" height="34" rx="4.25" fill="#FFFFFF" />
            <path
              d="M29.5 32.5L43 17.5C44.5 15.8 47.1 15.7 48.7 17.2C50.3 18.7 50.4 21.3 48.9 22.9L36.5 36.6L29.5 32.5Z"
              fill="#FFFFFF"
            />
            <path
              d="M29.2 31.4L36.8 29.8L48.7 42.4C50.2 44 50.1 46.6 48.5 48.1C46.9 49.6 44.3 49.5 42.8 47.9L29.2 31.4Z"
              fill="#CCFBF1"
            />
            <circle cx="46.5" cy="19.5" r="3.2" fill="#5EEAD4" />
          </svg>
          <div style={{ display: "flex", fontSize: 42, fontWeight: 700, letterSpacing: "-0.03em" }}>
            <span>Kaarya</span>
            <span style={{ color: "#2dd4bf" }}>Match</span>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: "100%",
            maxWidth: 960,
          }}
        >
          <div
            style={{
              fontSize: 64,
              lineHeight: 1.08,
              fontWeight: 700,
              letterSpacing: "-0.035em",
              whiteSpace: "pre-wrap",
            }}
          >
            {"Find the opportunities that\nmatch your career."}
          </div>
          <div
            style={{
              marginTop: 24,
              fontSize: 26,
              lineHeight: 1.4,
              color: "#a2b1c6",
              whiteSpace: "pre-wrap",
            }}
          >
            {"Government & private jobs, internships,\napprenticeships, graduate programmes,\nand walk-ins across India."}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 12 }}>
            {["Govt & PSU", "Private Jobs", "Internships", "Apprenticeships", "Walk-Ins"].map(
              (pill) => (
                <div
                  key={pill}
                  style={{
                    padding: "10px 18px",
                    borderRadius: 999,
                    border: "1px solid rgba(45,212,191,0.34)",
                    background: "rgba(20,184,166,0.12)",
                    color: "#99f6e4",
                    fontSize: 18,
                    fontWeight: 600,
                  }}
                >
                  {pill}
                </div>
              )
            )}
          </div>
          <div style={{ fontSize: 20, color: "#7c8fa9" }}>kaaryamatch.netlify.app</div>
        </div>
      </div>
    ),
    size
  );
}
