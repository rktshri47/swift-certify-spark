import { describe, expect, it } from "vitest";
import { joinState, meetingLink, recordingState, type JoinFacts } from "./online-join";

const at = (iso: string) => new Date(iso).getTime();
const facts = (p: Partial<JoinFacts> = {}): JoinFacts => ({ eventType: "virtual", published: true, completed: false, startDate: "2027-01-10T10:00:00Z", endDate: "2027-01-10T12:00:00Z", paymentStatus: "not_required", hasLink: true, ...p });
const during = at("2027-01-10T10:30:00Z");

describe("joinState", () => {
  it("opens 30 minutes before the start and closes at the end", () => {
    expect(joinState(facts(), at("2027-01-10T09:29:59Z"))).toBe("early");
    expect(joinState(facts(), at("2027-01-10T09:30:00Z"))).toBe("open");
    expect(joinState(facts(), at("2027-01-10T12:00:01Z"))).toBe("ended");
  });
  it("keeps the link back until the fee is paid or waived", () => {
    expect(joinState(facts({ paymentStatus: "pending" }), during)).toBe("fee");
    expect(joinState(facts({ paymentStatus: "paid" }), during)).toBe("open");
    expect(joinState(facts({ paymentStatus: "exempt" }), during)).toBe("open");
  });
  it("works for hybrid events and never for in-person or unpublished ones", () => {
    expect(joinState(facts({ eventType: "hybrid" }), during)).toBe("open");
    expect(joinState(facts({ eventType: "in_person" }), during)).toBe("none");
    expect(joinState(facts({ published: false }), during)).toBe("none");
  });
  it("closes when the organizer completes the event", () => expect(joinState(facts({ completed: true }), during)).toBe("ended"));
});

describe("meetingLink", () => {
  it("accepts meeting links, with or without https", () => {
    expect(meetingLink(" https://zoom.us/j/123?pwd=a ")).toBe("https://zoom.us/j/123?pwd=a");
    expect(meetingLink("meet.google.com/abc-defg-hij")).toBe("https://meet.google.com/abc-defg-hij");
  });
  it("refuses unsafe or unclear text", () => {
    for (const bad of ["", "javascript:alert(1)", "http://zoom.us/j/1", "Join here https://zoom.us/j/1", "zoom"]) expect(meetingLink(bad)).toBeNull();
  });
});

describe("recordingState", () => {
  it("opens at the event end, not during the live session", () => {
    expect(recordingState(facts(), during)).toBe("early");
    expect(recordingState(facts(), at("2027-01-10T12:00:00Z"))).toBe("open");
  });
  it("also opens when the organizer completes the event", () => {
    expect(recordingState(facts({ completed: true }), during)).toBe("open");
  });
  it("is available to all fee-cleared registrations without any attendance requirement", () => {
    for (const paymentStatus of ["paid", "exempt", "not_required"]) {
      expect(recordingState(facts({ completed: true, paymentStatus }), during)).toBe("open");
    }
    expect(recordingState(facts({ completed: true, paymentStatus: "pending" }), during)).toBe("fee");
  });
  it("requires a recording and a published online or hybrid event", () => {
    expect(recordingState(facts({ completed: true, hasLink: false }), during)).toBe("waiting");
    expect(recordingState(facts({ completed: true, eventType: "hybrid" }), during)).toBe("open");
    expect(recordingState(facts({ completed: true, published: false }), during)).toBe("none");
    expect(recordingState(facts({ completed: true, eventType: "in_person" }), during)).toBe("none");
  });
});
