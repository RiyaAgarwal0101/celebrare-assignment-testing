import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Camera,
  CheckCircle2,
  Clock3,
  ShieldCheck,
  Image as ImageIcon,
  ArrowLeft,
  RefreshCw,
  Plus,
  AlertTriangle,
} from "lucide-react";
import "./style.css";
const API = "/api";
async function call(path, opts = {}) {
  const r = await fetch(API + path, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Request failed");
  return d;
}
function App() {
  const [photographers, setPhotographers] = useState([]),
    [events, setEvents] = useState([]),
    [eventId, setEventId] = useState(""),
    [photos, setPhotos] = useState([]),
    [selected, setSelected] = useState([]),
    [email, setEmail] = useState(""),
    [payment, setPayment] = useState(null),
    [status, setStatus] = useState(null),
    [busy, setBusy] = useState(false),
    [tab, setTab] = useState("guest"),
    [notice, setNotice] = useState(""),
    [newName, setNewName] = useState(""),
    [newUpi, setNewUpi] = useState(""),
    [newEvent, setNewEvent] = useState(""),
    [owner, setOwner] = useState(""),
    [uploadEvent, setUploadEvent] = useState(""),
    [uploadFiles, setUploadFiles] = useState([]),
    [uploadPrice, setUploadPrice] = useState("5"),
    [uploading, setUploading] = useState(false),
    [demoCountdown, setDemoCountdown] = useState(false);
  async function refresh() {
    const [p, e] = await Promise.all([call("/photographers"), call("/events")]);
    setPhotographers(p);
    setEvents(e);
    if (!eventId && e[0]) setEventId(e[0].id);
  }
  useEffect(() => {
    refresh().catch((e) => setNotice(e.message));
  }, []);
  useEffect(() => {
    if (eventId) {
      call(`/events/${eventId}/photos`)
        .then((x) => setPhotos(x.photos))
        .catch((e) => setNotice(e.message));
      setSelected([]);
    }
  }, [eventId]);
  useEffect(() => {
    if (!payment) return;
    const timer = setInterval(
      () =>
        call(`/payments/${payment.id}`)
          .then((x) => setStatus(x))
          .catch(() => {}),
      1800,
    );
    return () => clearInterval(timer);
  }, [payment]);
  async function createPayment() {
    setBusy(true);
    setNotice("");
    try {
      const p = await call("/payments", {
        method: "POST",
        body: JSON.stringify({
          eventId,
          photoIds: selected,
          guestEmail: email,
        }),
      });
      setPayment(p);
      setStatus(p);
    } catch (e) {
      setNotice(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function demo(scenario) {
    try {
      const x = await call("/demo/bank-email", {
        method: "POST",
        body: JSON.stringify({ paymentId: payment.id, scenario }),
      });
      setNotice(
        x.accepted
          ? "Verified bank payment. Photos unlocked."
          : x.reason || x.error || "Bank email rejected",
      );
      const p = await call(`/payments/${payment.id}`);
      setStatus(p);
    } catch (e) {
      setNotice(e.message);
    }
  }
  // DEMO-ONLY SHORTCUT: remove this function and its button before live deployment.
  async function demoUnlockAfterFiveSeconds() {
    if (demoCountdown || status?.status !== "pending") return;
    setDemoCountdown(true);
    setNotice("DEMO ONLY: simulating a bank confirmation in 5 seconds…");
    await new Promise((resolve) => setTimeout(resolve, 5000));
    try {
      await demo("success");
    } finally {
      setDemoCountdown(false);
    }
  }
  async function addPhotographer() {
    try {
      await call("/photographers", {
        method: "POST",
        body: JSON.stringify({ name: newName, upiId: newUpi }),
      });
      setNewName("");
      setNewUpi("");
      await refresh();
      setNotice("Photographer added");
    } catch (e) {
      setNotice(e.message);
    }
  }
  async function addEvent() {
    try {
      await call("/events", {
        method: "POST",
        body: JSON.stringify({ photographerId: owner, name: newEvent }),
      });
      setNewEvent("");
      await refresh();
      setNotice("Event created");
    } catch (e) {
      setNotice(e.message);
    }
  }
  async function uploadPhotos() {
    if (!uploadEvent || !uploadFiles.length) return;
    setUploading(true);
    setNotice("");
    let completed = 0;
    try {
      for (const file of uploadFiles) {
        if (!file.type.startsWith("image/"))
          throw new Error(`${file.name} is not an image`);
        if (file.size > 15 * 1024 * 1024)
          throw new Error(`${file.name} exceeds the 15 MB limit`);
        const signed = await call("/uploads/sign", {
          method: "POST",
          body: JSON.stringify({ eventId: uploadEvent }),
        });
        const form = new FormData();
        form.append("file", file);
        form.append("api_key", signed.api_key);
        form.append("timestamp", String(signed.timestamp));
        form.append("folder", signed.folder);
        form.append("type", signed.type);
        form.append("signature", signed.signature);
        const uploaded = await fetch(
          `https://api.cloudinary.com/v1_1/${signed.cloud_name}/image/upload`,
          { method: "POST", body: form },
        );
        const asset = await uploaded.json();
        if (!uploaded.ok)
          throw new Error(asset.error?.message || "Cloudinary upload failed");
        await call(`/events/${uploadEvent}/photos`, {
          method: "POST",
          body: JSON.stringify({
            publicId: asset.public_id,
            title: file.name.replace(/\.[^.]+$/, ""),
            priceRupees: uploadPrice,
          }),
        });
        completed++;
      }
      setUploadFiles([]);
      const input = document.getElementById("photo-files");
      if (input) input.value = "";
      if (eventId === uploadEvent) {
        const result = await call(`/events/${eventId}/photos`);
        setPhotos(result.photos);
      }
      setNotice(`${completed} photo(s) uploaded successfully`);
    } catch (e) {
      setNotice(e.message);
    } finally {
      setUploading(false);
    }
  }
  const total =
    photos
      .filter((p) => selected.includes(p.id))
      .reduce((a, p) => a + p.price_paise, 0) / 100;
  const activeEvent = events.find((e) => e.id === eventId);
  return (
    <div className="shell">
      <header>
        <div className="brand">
          <div className="logo">
            <Camera />
          </div>
          <div>
            <b>Celebrare</b>
            <small>DIRECT UPI PHOTO PAYMENTS</small>
          </div>
        </div>
        <nav>
          <button
            className={tab === "guest" ? "active" : ""}
            onClick={() => {
              setTab("guest");
              setPayment(null);
            }}
          >
            Guest gallery
          </button>
          <button
            className={tab === "studio" ? "active" : ""}
            onClick={() => setTab("studio")}
          >
            Photographer setup
          </button>
        </nav>
      </header>
      {notice && (
        <div className="notice" onClick={() => setNotice("")}>
          {notice}
          <button>×</button>
        </div>
      )}
      {tab === "studio" ? (
        <main>
          <h1>Photographer setup</h1>
          <p className="sub">
            Add independent photographers and events. Each event is linked to
            its owner's UPI ID.
          </p>
          <div className="two">
            <section className="panel">
              <h2>
                <Camera size={18} /> Add photographer
              </h2>
              <label>Photographer name</label>
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Celebrare Photography"
              />
              <label>UPI ID</label>
              <input
                value={newUpi}
                onChange={(e) => setNewUpi(e.target.value)}
                placeholder="name@bank"
              />
              <button className="primary" onClick={addPhotographer}>
                <Plus size={16} /> Add photographer
              </button>
              <div className="list">
                {photographers.map((p) => (
                  <div className="listrow" key={p.id}>
                    <div>
                      <b>{p.name}</b>
                      <small>{p.upi_id}</small>
                    </div>
                    <span className="tag">ACTIVE</span>
                  </div>
                ))}
              </div>
            </section>
            <section className="panel">
              <h2>
                <ImageIcon size={18} /> Create event
              </h2>
              <label>Photographer</label>
              <select value={owner} onChange={(e) => setOwner(e.target.value)}>
                <option value="">Select photographer</option>
                {photographers.map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.name} · {p.upi_id}
                  </option>
                ))}
              </select>
              <label>Event name</label>
              <input
                value={newEvent}
                onChange={(e) => setNewEvent(e.target.value)}
                placeholder="e.g. College Fest 2026"
              />
              <button className="primary" onClick={addEvent}>
                <Plus size={16} /> Create event
              </button>
              <div className="list">
                {events.map((e) => (
                  <div className="listrow" key={e.id}>
                    <div>
                      <b>{e.name}</b>
                      <small>{e.photographer_name}</small>
                    </div>
                    <span className="tag">LIVE</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
          <section className="panel upload-panel">
            <h2>
              <ImageIcon size={18} /> Upload event photos
            </h2>
            <p className="upload-help">
              Choose an event, select multiple images and set a price per photo.
              Originals are stored as authenticated Cloudinary assets.
            </p>
            <label>Event</label>
            <select
              value={uploadEvent}
              onChange={(e) => setUploadEvent(e.target.value)}
            >
              <option value="">Select event</option>
              {events.map((e) => (
                <option value={e.id} key={e.id}>
                  {e.name} · {e.photographer_name}
                </option>
              ))}
            </select>
            <div className="upload-fields">
              <div>
                <label>Price per photo (₹)</label>
                <input
                  type="number"
                  min="1"
                  max="10000"
                  value={uploadPrice}
                  onChange={(e) => setUploadPrice(e.target.value)}
                />
              </div>
              <div>
                <label>Select photos</label>
                <input
                  id="photo-files"
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) =>
                    setUploadFiles(Array.from(e.target.files || []))
                  }
                />
              </div>
            </div>
            <div className="upload-bottom">
              <span>
                {uploadFiles.length
                  ? `${uploadFiles.length} file(s) selected · max 15 MB each`
                  : "JPG, PNG, WEBP supported"}
              </span>
              <button
                className="primary"
                disabled={!uploadEvent || !uploadFiles.length || uploading}
                onClick={uploadPhotos}
              >
                {uploading ? "Uploading…" : "Upload photos"}
              </button>
            </div>
          </section>
        </main>
      ) : (
        <main>
          <h1>Find your photos</h1>
          <p className="sub">
            Select your event, choose your photos and pay the photographer
            directly via UPI.
          </p>
          {!payment ? (
            <>
              <div className="toolbar">
                <div>
                  <label>SELECT EVENT</label>
                  <select
                    value={eventId}
                    onChange={(e) => setEventId(e.target.value)}
                  >
                    {events.map((e) => (
                      <option value={e.id} key={e.id}>
                        {e.name} — {e.photographer_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="event-owner">
                  {activeEvent?.photographer_name}
                  <small>Photographer</small>
                </div>
              </div>
              <div className="gallery-head">
                <div>
                  <h2>Event gallery</h2>
                  <p>{photos.length} photos</p>
                </div>
                <span>{selected.length} selected</span>
              </div>
              <div className="gallery">
                {photos.map((p) => (
                  <button
                    className={
                      "photo " + (selected.includes(p.id) ? "chosen" : "")
                    }
                    key={p.id}
                    onClick={() =>
                      setSelected((s) =>
                        s.includes(p.id)
                          ? s.filter((x) => x !== p.id)
                          : [...s, p.id],
                      )
                    }
                  >
                    <img src={p.preview_url} alt={p.title} />
                    <span className="photo-meta">
                      <b>{p.title}</b>
                      <small>
                        ₹{(p.price_paise / 100).toFixed(0)}{" "}
                        {selected.includes(p.id) ? " · SELECTED" : ""}
                      </small>
                    </span>
                    {selected.includes(p.id) && (
                      <CheckCircle2 className="check" />
                    )}
                  </button>
                ))}
              </div>
              <div className="checkout">
                <div>
                  <small>YOUR SELECTION</small>
                  <b>
                    {selected.length} photos · ₹{total.toFixed(2)}
                  </b>
                </div>
                <div className="emailbox">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Your email for receipt"
                  />
                  <button
                    disabled={!selected.length || !email || busy}
                    className="primary"
                    onClick={createPayment}
                  >
                    {busy ? "Creating…" : `Continue · ₹${total.toFixed(2)}`}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="payment-layout">
              <button
                className="back"
                onClick={() => {
                  setPayment(null);
                  setStatus(null);
                }}
              >
                <ArrowLeft size={16} /> Back to gallery
              </button>
              <section className="payment-card">
                <div className="eyebrow">PAYMENT REQUEST</div>
                <h2>Pay directly to photographer</h2>
                <p className="sub">
                  Scan this QR using any UPI app. Verify the payee name and
                  amount in your UPI app before paying.
                </p>
                <div className="amount">₹{payment.amount_rupees}</div>
                <div className="qr">
                  <img src={payment.qr} />
                </div>
                <b className="upi">{payment.upi_id}</b>
                <div className="request-id">Reference: {payment.id}</div>
                <div className="timer">
                  <Clock3 size={16} /> Valid for 5 minutes · Expires{" "}
                  {new Date(payment.expires_at).toLocaleTimeString()}
                </div>
                <div
                  className={
                    "status " +
                    (status?.status === "paid"
                      ? "success"
                      : status?.status === "expired"
                        ? "expired"
                        : "pending")
                  }
                >
                  {status?.status === "paid" ? (
                    <CheckCircle2 />
                  ) : status?.status === "expired" ? (
                    <AlertTriangle />
                  ) : (
                    <RefreshCw />
                  )}
                  <div>
                    <b>
                      {status?.status === "paid"
                        ? "Payment confirmed"
                        : status?.status === "expired"
                          ? "Request expired"
                          : "Waiting for payment confirmation"}
                    </b>
                    <small>
                      {status?.status === "paid"
                        ? "Your selected photos are unlocked."
                        : status?.status === "expired"
                          ? "A late payment needs manual reconciliation."
                          : "We verify the bank transaction before unlocking photos."}
                    </small>
                  </div>
                </div>
                {status?.status === "paid" && (
                  <div className="downloads">
                    <h3>Your photos are ready</h3>
                    {status.photos.map((p) => (
                      <a
                        key={p.id}
                        href={p.download_url}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {p.title} <span>Download ↗</span>
                      </a>
                    ))}
                  </div>
                )}
              </section>
              {import.meta.env.DEV && (
                <section className="panel demo-panel">
                  <div className="eyebrow">DEVELOPER DEMO CONTROLS</div>
                  <h3>Simulate bank email</h3>
                  <p>
                    These controls are for the local demo only. They do not
                    initiate a real UPI transfer.
                  </p>
                  <div className="demo-warning">
                    <b>DEMO SHORTCUT — REMOVE BEFORE LIVE DEPLOYMENT</b>
                    <span>
                      This button fakes a successful confirmation after 5
                      seconds. It does not check your bank, UPI app, or inbox.
                      Never enable it in production.
                    </span>
                  </div>
                  {status?.status === "pending" && (
                    <button
                      className="demo-action demo-unlock"
                      disabled={demoCountdown}
                      onClick={demoUnlockAfterFiveSeconds}
                    >
                      {demoCountdown
                        ? "◷ Simulating payment…"
                        : "▶ Demo: unlock photos after 5 seconds"}
                    </button>
                  )}
                  <button
                    className="demo-action"
                    disabled={demoCountdown}
                    onClick={() => demo("success")}
                  >
                    ✓ Valid bank email — success
                  </button>
                  <button
                    className="demo-action"
                    disabled={demoCountdown}
                    onClick={() => demo("untrusted")}
                  >
                    ✕ Untrusted sender / DKIM fail
                  </button>
                  <button
                    className="demo-action"
                    disabled={demoCountdown}
                    onClick={() => demo("wrong-amount")}
                  >
                    ₹ Incorrect amount
                  </button>
                  <button
                    className="demo-action"
                    disabled={demoCountdown}
                    onClick={() => demo("duplicate")}
                  >
                    ↻ Duplicate transaction
                  </button>
                  <button
                    className="demo-action"
                    disabled={demoCountdown}
                    onClick={() => demo("late")}
                  >
                    ◷ Payment after 5 minutes
                  </button>
                  <div className="security-note">
                    <ShieldCheck size={17} />
                    <span>
                      Only a verified, matching, in-window transaction can
                      unlock the selected photos.
                    </span>
                  </div>
                </section>
              )}
            </div>
          )}
        </main>
      )}
      <footer>
        <span>Celebrare - Direct to photographer UPI</span>
      </footer>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
