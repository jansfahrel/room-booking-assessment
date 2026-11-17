
package service

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"strings"
	"time"
	"unicode/utf8"

	"example.com/room-booking/internal/model"
	"example.com/room-booking/internal/repository"
)

var (
	ErrInvalid  = errors.New("invalid input")
	ErrConflict = repository.ErrConflict
)

type Service struct {
	store repository.Store
}

func New(store repository.Store) *Service {
	return &Service{store: store}
}

// USERS

func (s *Service) Users(ctx context.Context) ([]model.User, error) {
	return s.store.Users(ctx)
}

// LOGIN

func (s *Service) Login(
	ctx context.Context,
	userID string,
) (model.User, string, error) {
	userID = strings.TrimSpace(userID)

	if userID == "" {
		return model.User{}, "", ErrInvalid
	}

	user, err := s.store.User(ctx, userID)
	if err != nil {
		return model.User{}, "", err
	}

	secret := make([]byte, 32)

	if _, err := rand.Read(secret); err != nil {
		return model.User{}, "", err
	}

	token := hex.EncodeToString(secret)

	err = s.store.CreateSession(
		ctx,
		token,
		user.ID,
		time.Now().Add(7*24*time.Hour),
	)
	if err != nil {
		return model.User{}, "", err
	}

	return user, token, nil
}

// SESSION

func (s *Service) SessionUser(
	ctx context.Context,
	token string,
) (model.User, error) {
	if strings.TrimSpace(token) == "" {
		return model.User{}, repository.ErrNotFound
	}

	return s.store.SessionUser(ctx, token)
}

func (s *Service) Logout(ctx context.Context, token string) error {
	if strings.TrimSpace(token) == "" {
		return nil
	}

	return s.store.DeleteSession(ctx, token)
}

// ROOMS

func (s *Service) Rooms(ctx context.Context) ([]model.Room, error) {
	return s.store.Rooms(ctx)
}

func (s *Service) Room(
	ctx context.Context,
	id string,
) (model.Room, error) {
	id = strings.TrimSpace(id)

	if id == "" {
		return model.Room{}, ErrInvalid
	}

	return s.store.Room(ctx, id)
}

func (s *Service) UpdateRoomDescription(
	ctx context.Context,
	id string,
	description string,
) (model.Room, error) {
	id = strings.TrimSpace(id)
	description = strings.TrimSpace(description)

	if id == "" || description == "" || utf8.RuneCountInString(description) > 500 {
		return model.Room{}, ErrInvalid
	}

	return s.store.UpdateRoomDescription(ctx, id, description)
}

// TIME VALIDATION

func parseBookingTime(value string) (time.Time, error) {
	value = strings.TrimSpace(value)

	parsed, err := time.Parse(time.RFC3339, value)
	if err != nil {
		return time.Time{}, ErrInvalid
	}

	return parsed, nil
}

// CREATE BOOKING

func (s *Service) CreateBooking(
	ctx context.Context,
	organizerID string,
	roomID string,
	startsAt string,
	endsAt string,
	purpose string,
) (model.Booking, error) {
	organizerID = strings.TrimSpace(organizerID)
	roomID = strings.TrimSpace(roomID)
	purpose = strings.TrimSpace(purpose)

	if organizerID == "" ||
		roomID == "" ||
		purpose == "" ||
		utf8.RuneCountInString(purpose) > 200 {
		return model.Booking{}, ErrInvalid
	}

	start, err := parseBookingTime(startsAt)
	if err != nil {
		return model.Booking{}, ErrInvalid
	}

	end, err := parseBookingTime(endsAt)
	if err != nil {
		return model.Booking{}, ErrInvalid
	}

	if !start.Before(end) {
		return model.Booking{}, ErrInvalid
	}

	if _, err := s.store.Room(ctx, roomID); err != nil {
		return model.Booking{}, err
	}

	if _, err := s.store.User(ctx, organizerID); err != nil {
		return model.Booking{}, err
	}

	randomID := make([]byte, 16)

	if _, err := rand.Read(randomID); err != nil {
		return model.Booking{}, err
	}

	booking := model.Booking{
		ID:          "b-" + hex.EncodeToString(randomID),
		RoomID:      roomID,
		OrganizerID: organizerID,
		StartsAt:    start,
		EndsAt:      end,
		Purpose:     purpose,
	}

	if err := s.store.CreateBooking(ctx, booking); err != nil {
		return model.Booking{}, err
	}

	return booking, nil
}

// FIND AVAILABLE ROOMS

func (s *Service) AvailableRooms(
	ctx context.Context,
	startsAt string,
	endsAt string,
	attendees int,
) ([]model.Room, error) {
	if attendees < 1 {
		return nil, ErrInvalid
	}

	start, err := parseBookingTime(startsAt)
	if err != nil {
		return nil, ErrInvalid
	}

	end, err := parseBookingTime(endsAt)
	if err != nil {
		return nil, ErrInvalid
	}

	if !start.Before(end) {
		return nil, ErrInvalid
	}

	return s.store.AvailableRooms(
		ctx,
		start,
		end,
		attendees,
	)
}

// EXISTING BOOKINGS

func (s *Service) Bookings(
	ctx context.Context,
	roomID string,
) ([]model.Booking, error) {
	roomID = strings.TrimSpace(roomID)

	if roomID == "" {
		return nil, ErrInvalid
	}

	if _, err := s.store.Room(ctx, roomID); err != nil {
		return nil, err
	}

	return s.store.Bookings(ctx, roomID)
}

// CALENDAR EVENTS

func (s *Service) CalendarEvents(
	ctx context.Context,
	date string,
) ([]model.CalendarEvent, error) {
	date = strings.TrimSpace(date)

	if date == "" {
		return s.store.CalendarEvents(ctx, nil)
	}

	location, err := time.LoadLocation("Asia/Jakarta")
	if err != nil {
		return nil, err
	}

	day, err := time.ParseInLocation(
		"2006-01-02",
		date,
		location,
	)
	if err != nil || day.Format("2006-01-02") != date {
		return nil, ErrInvalid
	}

	return s.store.CalendarEvents(ctx, &day)
}
