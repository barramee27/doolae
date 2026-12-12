import { useCallback, useEffect, useRef, useState } from "react";
import { distanceMeter, goal } from "./distance";

type Activity = "idle" | "opening" | "camera" | "locating" | "tracking" | "complete";
type Notice = "camera" | "position" | "accuracy" | "hidden" | null;
interface Session {
  stream?: MediaStream;
  watch?: number;
  video?: HTMLVideoElement;
}

function release(session: Session | null) {
  if (!session) return;
  if (session.watch !== undefined) navigator.geolocation.clearWatch(session.watch);
  for (const track of session.stream?.getTracks() ?? []) track.stop();
  if (session.video) session.video.srcObject = null;
}

export function useSensors(allowed: boolean) {
  const video = useRef<HTMLVideoElement>(null);
  const current = useRef<Session | null>(null);
  const [activity, setActivity] = useState<Activity>("idle");
  const [metres, setMetres] = useState(0);
  const [notice, setNotice] = useState<Notice>(null);
  const stop = useCallback((reason: Notice = null) => {
    const old = current.current;
    current.current = null;
    release(old);
    setActivity("idle");
    setNotice(reason);
    setMetres(0);
  }, []);
  useEffect(() => {
    const hide = () => {
      if (document.hidden && current.current) stop("hidden");
    };
    const leave = () => {
      if (current.current) stop("hidden");
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", leave);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", leave);
      const old = current.current;
      current.current = null;
      release(old);
    };
  }, [stop]);
  useEffect(() => {
    if (!allowed && (activity === "tracking" || activity === "locating" || activity === "complete"))
      stop();
  }, [activity, allowed, stop]);
  async function camera() {
    if (current.current || activity !== "idle" || document.hidden) return;
    const session: Session = {};
    current.current = session;
    setActivity("opening");
    setNotice(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } },
        audio: false,
      });
      session.stream = stream;
      // A browser may resolve a pending permission prompt after this dialog closed.
      if (current.current !== session) {
        release(session);
        return;
      }
      const element = video.current;
      if (!element) {
        stop("camera");
        return;
      }
      session.video = element;
      for (const track of stream.getVideoTracks())
        track.onended = () => {
          if (current.current === session) stop("camera");
        };
      element.srcObject = stream;
      await element.play();
      if (current.current === session) setActivity("camera");
    } catch {
      if (current.current === session) stop("camera");
    }
  }
  function measure() {
    if (!allowed || current.current || activity !== "idle" || document.hidden) return;
    const session: Session = {};
    current.current = session;
    const sample = distanceMeter();
    setActivity("locating");
    setMetres(0);
    setNotice(null);
    try {
      const watch = navigator.geolocation.watchPosition(
        (fix) => {
          if (current.current !== session) return;
          const distance = sample(fix);
          if (distance === null) {
            setNotice("accuracy");
            return;
          }
          setNotice(null);
          setMetres(Math.floor(distance));
          if (distance >= goal) {
            current.current = null;
            release(session);
            setActivity("complete");
          } else setActivity("tracking");
        },
        () => {
          if (current.current === session) stop("position");
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 },
      );
      if (current.current === session) session.watch = watch;
      else navigator.geolocation.clearWatch(watch);
    } catch {
      stop("position");
    }
  }
  return { activity, metres, notice, video, stop, camera, measure };
}
