import { useEffect, useState } from "react";

export default function GameCountdown({ deadline, serverNow }) {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!deadline || !Number.isFinite(serverNow)) {
      setSeconds(0);
      return;
    }

    const remainingAtReceipt = Math.max(0, deadline - serverNow);
    const anchor = performance.now();

    function update() {
      const elapsed = performance.now() - anchor;

      setSeconds(
        Math.max(0, Math.ceil((remainingAtReceipt - elapsed) / 1000))
      );
    }

    update();

    const timer = setInterval(update, 100);

    return () => clearInterval(timer);
  }, [deadline, serverNow]);

  return (
    <div
      className={`fast-countdown ${seconds <= 5 ? "fast-countdown-low" : ""}`}
      role="timer"
      aria-label={`${seconds} seconds remaining`}
    >
      {seconds}
    </div>
  );
}