"use client";

export default function RestartButton({ ip }: Readonly<{ ip: string }>) {
  const onSubmit: React.FormEventHandler<HTMLFormElement> = (e) => {
    if (!confirm("Are you sure you want to restart this device?")) {
      e.preventDefault();
    }
  };

  return (
    <form action="/device/restart" method="POST" onSubmit={onSubmit}>
      <input type="hidden" name="ip" value={ip} />
      <button className="rounded bg-foreground text-background px-4 py-2" type="submit">
        Restart device
      </button>
    </form>
  );
}