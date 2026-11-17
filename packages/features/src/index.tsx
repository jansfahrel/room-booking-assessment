
"use client";

import { api, type Booking, type Person, type Room, type AvailableRoomParams } from "@room-booking/api";
import { Button, Card, Field, Notice, Stack } from "@room-booking/ui";
import { useGetIdentity, useList, useLogout, useOne, useUpdate } from "@refinedev/core";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(new Date(value));
}

function toJakartaISO(date: string, time: string) {
  return new Date(`${date}T${time}:00+07:00`).toISOString();
}

// APP SHELL

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: person, isLoading } = useGetIdentity<Person>();
  const { mutateAsync: logout, isPending: loggingOut } = useLogout();
  const [logoutError, setLogoutError] = useState("");

  async function signOut() {
    setLogoutError("");

    try {
      await logout();
      queryClient.clear();
      router.replace("/login");
    } catch {
      setLogoutError("Could not sign out. Try again.");
    }
  }

  useEffect(() => {
    if (!isLoading && !person) router.replace("/login");
  }, [isLoading, person, router]);

  if (isLoading || !person) {
    return (
      <main className="shell" data-testid="session-loading">
        <Notice>Checking demo session…</Notice>
      </main>
    );
  }

  return (
    <>
      <header className="app-header">
        <div className="header-inner">
          <Link className="brand" href="/rooms">
            Common Room
          </Link>

          <div className="header-actions">
            <span className="session-name">{person.name}</span>

            <Button
              variant="quiet"
              type="button"
              disabled={loggingOut}
              onClick={signOut}
              data-testid="logout-button"
            >
              Sign out
            </Button>
          </div>
        </div>

        {logoutError && (
          <div className="header-inner">
            <Notice tone="error" data-testid="logout-error">
              {logoutError}
            </Notice>
          </div>
        )}
      </header>

      <main className="shell">{children}</main>
    </>
  );
}

// DEMO LOGIN

export function DemoLogin() {
  const router = useRouter();

  const [people, setPeople] = useState<Person[]>([]);
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    api.users()
      .then(({ data }) => {
        if (active) {
          setPeople(data);
          setSelected(data[0]?.id ?? "");
        }
      })
      .catch((cause) => {
        if (active) setError(cause.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function signIn(event: React.FormEvent) {
    event.preventDefault();

    setSubmitting(true);
    setError("");

    try {
      await api.login(selected);
      router.replace("/rooms");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Sign in failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="login-screen">
      <Card className="login-card">
        <Stack>
          <span className="eyebrow">CAMPUS COMMUNITY SPACES</span>

          <h1>Find a room for your next gathering.</h1>

          <p className="muted">
            Explore shared rooms and their reservations using a demo profile.
          </p>

          {loading ? (
            <Notice data-testid="people-loading">
              Loading demo people…
            </Notice>
          ) : error ? (
            <Notice tone="error" data-testid="login-error">
              {error}
            </Notice>
          ) : people.length === 0 ? (
            <Notice data-testid="people-empty">
              No demo people are available.
            </Notice>
          ) : (
            <form className="stack" onSubmit={signIn}>
              <Field id="demo-person" label="Continue as">
                <select
                  id="demo-person"
                  value={selected}
                  onChange={(event) => setSelected(event.target.value)}
                  data-testid="person-select"
                >
                  {people.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.name}
                    </option>
                  ))}
                </select>
              </Field>

              <Button
                type="submit"
                disabled={!selected || submitting}
                data-testid="login-button"
              >
                {submitting ? "Signing in…" : "Enter the space"}
              </Button>
            </form>
          )}

          <p className="fine-print">
            Demo dates: May 13–15, 2030 · Asia/Jakarta
          </p>
        </Stack>
      </Card>
    </main>
  );
}

// ROOM SEARCH AND BOOKING

function RoomSearch() {
  const [date, setDate] = useState("2030-05-13");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:00");
  const [attendees, setAttendees] = useState("1");
  const [purpose, setPurpose] = useState("");

  const [results, setResults] = useState<Room[]>([]);
  const [searched, setSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [bookingRoomId, setBookingRoomId] = useState("");
  const [searchedParams, setSearchedParams] = useState<AvailableRoomParams | null>(null);

  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  function getSearchParams(): AvailableRoomParams {
    if (!date || !startTime || !endTime) {
      throw new Error("Please complete the date and time fields.");
    }

    if (endTime <= startTime) {
      throw new Error("End time must be later than start time.");
    }

    const totalAttendees = Number(attendees);

    if (!Number.isInteger(totalAttendees) || totalAttendees < 1) {
      throw new Error("Attendees must be at least 1.");
    }

    return {
      startsAt: toJakartaISO(date, startTime),
      endsAt: toJakartaISO(date, endTime),
      attendees: totalAttendees,
    };
  }

  async function searchRooms() {
    setError("");
    setFeedback("");
    setSearching(true);

    try {
      const params = getSearchParams();
      const response = await api.availableRooms(params);

      setResults(response.data);
      setSearchedParams(params);
      setSearched(true);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not search rooms.",
      );

      setResults([]);
      setSearchedParams(null);
      setSearched(false);
    } finally {
      setSearching(false);
    }
  }

  async function bookRoom(room: Room) {
    setError("");
    setFeedback("");

    if (!purpose.trim()) {
      setError("Please enter the purpose of your booking.");
      return;
    }

    if (!searchedParams) {
      setError("Please search for available rooms again.");
      return;
    }

    setBookingRoomId(room.id);

    try {
      await api.createBooking(room.id, {
        startsAt: searchedParams.startsAt,
        endsAt: searchedParams.endsAt,
        purpose: purpose.trim(),
      });

      setFeedback(`Successfully booked ${room.name}.`);
      setPurpose("");

      const response = await api.availableRooms(searchedParams);
      setResults(response.data);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not create booking.",
      );
    } finally {
      setBookingRoomId("");
    }
  }

  return (
    <Card>
      <Stack>
        <div>
          <span className="eyebrow">FIND YOUR SPACE</span>

          <h2>Search available rooms</h2>

          <p className="muted">
            Find a room based on your schedule and number of attendees.
          </p>
        </div>

        <form
          className="stack"
          onSubmit={(event) => {
            event.preventDefault();
            void searchRooms();
          }}
        >
          <Field id="booking-date" label="Booking date">
            <input
              id="booking-date"
              type="date"
              value={date}
              onChange={(event) => {
                setDate(event.target.value);
                setError("");
              }}
              required
              data-testid="search-date"
            />
          </Field>

          <div className="form-grid">
            <Field id="start-time" label="Start time">
              <input
                id="start-time"
                type="time"
                value={startTime}
                onChange={(event) => {
                  setStartTime(event.target.value);
                  setError("");
                }}
                required
                data-testid="search-start-time"
              />
            </Field>

            <Field id="end-time" label="End time">
              <input
                id="end-time"
                type="time"
                value={endTime}
                onChange={(event) => {
                  setEndTime(event.target.value);
                  setError("");
                }}
                required
                data-testid="search-end-time"
              />
            </Field>
          </div>

          <Field
            id="attendees"
            label="Total attendees (including you)"
          >
            <input
              id="attendees"
              type="number"
              min="1"
              step="1"
              value={attendees}
              onChange={(event) => {
                setAttendees(event.target.value);
                setError("");
              }}
              required
              data-testid="search-attendees"
            />
          </Field>

          <Field
            id="booking-purpose"
            label="Booking purpose (required when booking)"
          >
            <input
              id="booking-purpose"
              type="text"
              maxLength={200}
              placeholder="e.g. Project discussion"
              value={purpose}
              onChange={(event) => {
                setPurpose(event.target.value);
                setError("");
              }}
              data-testid="booking-purpose"
            />
          </Field>

          <p className="muted">
            You can search without entering a purpose. A purpose is required
            only when you book a room.
          </p>

          <Button
            type="submit"
            disabled={searching || Boolean(bookingRoomId)}
            data-testid="search-rooms"
          >
            {searching ? "Searching…" : "Search available rooms"}
          </Button>
        </form>

        {error && (
          <Notice tone="error" data-testid="search-error">
            {error}
          </Notice>
        )}

        {feedback && (
          <Notice tone="success" data-testid="booking-feedback">
            {feedback}
          </Notice>
        )}

        {searched && (
          <div className="stack" data-testid="search-results">
            <h3>Available rooms ({results.length})</h3>

            {results.length === 0 ? (
              <Notice data-testid="no-available-rooms">
                No rooms are available for the selected schedule and capacity.
              </Notice>
            ) : (
              results.map((room) => (
                <Card key={room.id}>
                  <Stack>
                    <div>
                      <span className="eyebrow">
                        CAPACITY · {room.capacity} PEOPLE
                      </span>

                      <h3>{room.name}</h3>

                      <p className="muted">
                        {room.description || "No description yet."}
                      </p>
                    </div>

                    <Button
                      type="button"
                      disabled={Boolean(bookingRoomId) || searching}
                      onClick={() => void bookRoom(room)}
                      data-testid={`book-room-${room.id}`}
                    >
                      {bookingRoomId === room.id
                        ? "Booking…"
                        : "Book this room"}
                    </Button>

                    <Link
                      className="text-link"
                      href={`/rooms/${encodeURIComponent(room.id)}`}
                    >
                      View room details →
                    </Link>
                  </Stack>
                </Card>
              ))
            )}
          </div>
        )}
      </Stack>
    </Card>
  );
}

// ROOM DIRECTORY

export function RoomDirectory() {
  const { query, result } = useList<Room>({
    resource: "rooms",
    pagination: { mode: "off" },
  });

  const { isLoading, isError, error, refetch } = query;
  const rooms = result.data ?? [];

  return (
    <AppShell>
      <Stack>
        <div className="page-heading">
          <span className="eyebrow">YOUR SHARED SPACES</span>

          <h1>Rooms for every gathering</h1>

          <p className="muted">
            Choose a room to see its details and existing reservations.
          </p>
        </div>

        <RoomSearch />

        <Notice>
          Fixture reservations are shown for May 13–15, 2030 in Asia/Jakarta.
        </Notice>

        {isLoading ? (
          <Notice data-testid="rooms-loading">
            Loading rooms…
          </Notice>
        ) : isError ? (
          <Card>
            <Notice tone="error" data-testid="rooms-error">
              {error?.message || "Could not load rooms."}
            </Notice>

            <Button
              type="button"
              onClick={() => refetch()}
              data-testid="rooms-retry"
            >
              Try again
            </Button>
          </Card>
        ) : rooms.length === 0 ? (
          <Notice data-testid="rooms-empty">
            No rooms are available.
          </Notice>
        ) : (
          <div className="room-grid" data-testid="room-list">
            {rooms.map((room) => (
              <Link
                className="room-link"
                href={`/rooms/${encodeURIComponent(room.id)}`}
                key={room.id}
                data-testid={`room-${room.id}`}
              >
                <Card className="room-card">
                  <span className="eyebrow">
                    SPACE · {room.capacity} PEOPLE
                  </span>

                  <h2>{room.name}</h2>

                  <p className="muted">
                    {room.description || "No description yet."}
                  </p>

                  <div className="amenities">
                    {room.amenities.map((amenity) => (
                      <span className="chip" key={amenity}>
                        {amenity}
                      </span>
                    ))}
                  </div>

                  <span className="text-link">View room →</span>
                </Card>
              </Link>
            ))}
          </div>
        )}
      </Stack>
    </AppShell>
  );
}

// ROOM RESERVATIONS

function Reservations({ roomId }: { roomId: string }) {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    api.bookings(roomId)
      .then(({ data }) => {
        if (active) setBookings(data);
      })
      .catch((cause) => {
        if (active) setError(cause.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [roomId]);

  return (
    <Card>
      <h2>Existing reservations</h2>

      <p className="muted">
        All times shown in Asia/Jakarta.
      </p>

      {loading ? (
        <Notice data-testid="bookings-loading">
          Loading reservations…
        </Notice>
      ) : error ? (
        <Notice tone="error" data-testid="bookings-error">
          {error}
        </Notice>
      ) : bookings.length === 0 ? (
        <Notice data-testid="bookings-empty">
          No reservations for this room yet.
        </Notice>
      ) : (
        <ul className="booking-list" data-testid="booking-list">
          {bookings.map((booking) => (
            <li
              key={booking.id}
              data-testid={`booking-${booking.id}`}
            >
              <strong>{booking.purpose}</strong>

              <span>
                {formatTime(booking.startsAt)} – {formatTime(booking.endsAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// ROOM DESCRIPTION

function RoomDescription({ room }: { room: Room }) {
  const [editing, setEditing] = useState(false);
  const [description, setDescription] = useState(room.description);
  const [feedback, setFeedback] = useState("");
  const [isPending, setIsPending] = useState(false);

  const { mutateAsync } = useUpdate<Room>();

  useEffect(() => {
    setDescription(room.description);
  }, [room.description]);

  async function save(event: React.FormEvent) {
    event.preventDefault();

    setFeedback("");
    setIsPending(true);

    try {
      await mutateAsync({
        resource: "rooms",
        id: room.id,
        values: { description },
      });

      setEditing(false);
      setFeedback("Description saved.");
    } catch (cause) {
      setFeedback(
        cause instanceof Error
          ? cause.message
          : "Could not save the description.",
      );
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Card>
      <div className="section-head">
        <div>
          <h2>About this room</h2>

          <p className="muted">
            A short note to help members choose.
          </p>
        </div>

        {!editing && (
          <Button
            type="button"
            variant="quiet"
            onClick={() => {
              setFeedback("");
              setEditing(true);
            }}
            data-testid="edit-description"
          >
            Edit description
          </Button>
        )}
      </div>

      {editing ? (
        <form className="stack" onSubmit={save}>
          <Field id="room-description" label="Description" required>
            <textarea
              id="room-description"
              rows={4}
              maxLength={500}
              required
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              data-testid="description-input"
            />
          </Field>

          <div className="button-row">
            <Button
              type="submit"
              disabled={isPending || !description.trim()}
              data-testid="save-description"
            >
              {isPending ? "Saving…" : "Save"}
            </Button>

            <Button
              type="button"
              variant="quiet"
              disabled={isPending}
              onClick={() => {
                setDescription(room.description);
                setEditing(false);
                setFeedback("");
              }}
              data-testid="cancel-description"
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <p>{room.description || "No description yet."}</p>
      )}

      {feedback && (
        <Notice
          tone={editing ? "error" : "success"}
          data-testid="description-feedback"
        >
          {feedback}
        </Notice>
      )}
    </Card>
  );
}

// ROOM DETAIL

export function RoomDetail({ id }: { id: string }) {
  const { query, result: room } = useOne<Room>({
    resource: "rooms",
    id,
  });

  const { isLoading, isError, error, refetch } = query;

  return (
    <AppShell>
      <Stack>
        <Link
          className="back-link"
          href="/rooms"
          data-testid="back-to-rooms"
        >
          ← All rooms
        </Link>

        {isLoading ? (
          <Notice data-testid="room-loading">
            Loading room…
          </Notice>
        ) : isError || !room ? (
          <Card>
            <Notice tone="error" data-testid="room-error">
              {error?.message || "Room unavailable."}
            </Notice>

            <Button
              type="button"
              onClick={() => refetch()}
              data-testid="room-retry"
            >
              Try again
            </Button>
          </Card>
        ) : (
          <>
            <div className="page-heading">
              <span className="eyebrow">SHARED SPACE</span>

              <h1>{room.name}</h1>

              <p className="muted">
                Seats {room.capacity} people
              </p>

              <div className="amenities">
                {room.amenities.map((amenity) => (
                  <span className="chip" key={amenity}>
                    {amenity}
                  </span>
                ))}
              </div>
            </div>

            <div className="detail-grid">
              <RoomDescription room={room} />
              <Reservations roomId={room.id} />
            </div>
          </>
        )}
      </Stack>
    </AppShell>
  );
}
