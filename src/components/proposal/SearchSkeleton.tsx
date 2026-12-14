"use client";

import { useEffect, useState, CSSProperties } from "react";

const pulseStyle = (show: boolean): CSSProperties => ({
  opacity: show ? 0.45 : 1,
  transition: "opacity 700ms ease",
});

export default function SearchSkeleton({ count = 3 }: { count?: number }) {
  const [show, setShow] = useState(true);
  useEffect(() => {
    const t = setInterval(() => setShow((s) => !s), 1400);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="search-skeleton">
      <div className="travel-results-bar">
        <h2 className="travel-results-title">Gå på opdagelse</h2>
      </div>
      <div className="travel-cards">
        {[...Array(count)].map((_, i) => (
          <div key={i} className="travel-card" style={pulseStyle(show)}>
            <div className="travel-card-body">
              <div className="travel-card-flags">
                <span style={pulseStyle(show)}>Søger …</span>
                <span style={pulseStyle(show)}>•</span>
                <span style={pulseStyle(show)}>Pris ukendt</span>
              </div>
              <div className="travel-card-overview">
                <div className="travel-card-title">
                  <h3 style={pulseStyle(show)}>Rejseforslag</h3>
                </div>
                <div className="travel-card-price" style={pulseStyle(show)}>
                  <p>- kr</p>
                </div>
              </div>
              <div className="travel-card-meta" style={pulseStyle(show)}>
                <strong>CPH → ?</strong> · <strong>?</strong>
              </div>
              <div className="travel-card-dates" style={pulseStyle(show)}>
                <strong>? — ?</strong>
              </div>
              <div className="travel-details">
                <summary style={pulseStyle(show)}>Flydetaljer</summary>
                <dl className="travel-itinerary">
                  <dt style={pulseStyle(show)}>Flyselskab</dt>
                  <dd style={pulseStyle(show)}>—</dd>
                  <dt style={pulseStyle(show)}>Rute</dt>
                  <dd style={pulseStyle(show)}>—</dd>
                  <dt style={pulseStyle(show)}>Flyvetid</dt>
                  <dd style={pulseStyle(show)}>—</dd>
                </dl>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
