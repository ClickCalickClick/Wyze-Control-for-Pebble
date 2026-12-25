#pragma once
#include <pebble.h>

// The original Pebble and Pebble Steel (aplite) give an app 24 KB for its code and all
// its data, so they get a shorter device list, narrower fields and small messages.
#ifdef PBL_PLATFORM_APLITE
#define MAX_DEVICES 30
#define CAM_CHUNK_BYTES 500          // Must match CAM_CHUNK_SIZE_APLITE in index.js
#define INBOX_BYTES 600              // One picture chunk plus its four numbers
#define OUTBOX_BYTES 64              // The largest request is three numbers
// Log lines are left out as well: their text alone takes several hundred bytes
#undef APP_LOG
#define APP_LOG(...) ((void)0)
typedef int8_t device_field_t;
typedef uint8_t device_index_t;
#else
#define MAX_DEVICES 50
#define CAM_CHUNK_BYTES 1500         // Must match CAM_CHUNK_SIZE in index.js
#define INBOX_BYTES app_message_inbox_size_maximum()
#define OUTBOX_BYTES 512
typedef int device_field_t;
typedef int device_index_t;
#endif
#define TITLE_BAR_HEIGHT PBL_IF_ROUND_ELSE(44, 20)
// Wyze brand accent. Closest 6-bit Pebble palette match to Wyze's green (~#00C19A).
#define WYZE_GREEN GColorJaegerGreen

typedef struct {
  device_field_t id;
  device_field_t type_index;
  char name[32];
  char type_name[16];
  device_field_t state;
  device_field_t online;
  device_field_t has_garage;
} WyzeDevice;

extern WyzeDevice s_devices[MAX_DEVICES];
extern int s_device_count;

// 0 = no auth (show "Open Settings on phone")
// 1 = authenticated, loading devices (show "Loading...")
// 2 = devices received
// 3 = refreshing (has cached data, fetching updates)
extern int s_auth_state;

// Optional free-text progress line from the phone (e.g. "Reconnecting…").
// Empty string means "no override" — fall back to the default state text.
extern char s_auth_message[32];

void wyze_app_message_init(void);
void wyze_data_request_refresh(void);
void wyze_data_toggle_device(int device_id);
void wyze_data_set_property(int device_id, int action_type, int action_value);

void menu_types_window_push(void);
void menu_types_reload_data(void);
// void wyze_data_test_auth(void);  // TEST menu — uncommented for testing
void menu_devices_window_push(int type_index);
void menu_devices_reload_data(void);
void window_device_action_push(int device_index);
void window_device_action_refresh(void);
void menu_light_actions_window_push(int device_index);
void menu_light_actions_reload_data(void);
void window_garage_push(int device_index);
void window_garage_refresh(void);
void window_garage_receive_chunk(int chunk_index, int chunk_total, uint8_t *data, int data_len, int width, int height);
void window_garage_receive_event(const char *event_type, const char *event_time);
void window_garage_receive_progress(int percent);

// Scale data
#define SCALE_BUF_LEN 32
typedef struct {
  char weight[SCALE_BUF_LEN];
  char body_fat[SCALE_BUF_LEN];
  char bmi[SCALE_BUF_LEN];
  char muscle[SCALE_BUF_LEN];
  char water[SCALE_BUF_LEN];
  char date[SCALE_BUF_LEN];
} ScaleData;
extern ScaleData s_scale_data;
void window_scale_push(int device_index);
void window_scale_refresh(void);

// Camera
void window_camera_push(int device_index);
void window_camera_receive_chunk(int chunk_index, int chunk_total, uint8_t *data, int data_len, int width, int height);
void window_camera_receive_event(const char *event_type, const char *event_time);
void window_camera_receive_progress(int percent);

// Vacuum
typedef struct {
  int battery;
  int mode;
  int online;
  char mode_text[24];
} VacuumData;
extern VacuumData s_vacuum_data;
void window_vacuum_push(int device_index);
void window_vacuum_refresh(void);

// Thermostat
typedef struct {
  int temp_x10;       // Current temperature x10 (e.g. 723 = 72.3°F)
  int humidity;
  int heat_sp;
  int cool_sp;
  int online;
  char mode[16];      // "OFF" "AUTO" "COOL" "HEAT"
  char fan[16];       // "auto" "on" "cycle"
  char working[16];   // "idle" "heating" "cooling" "fan"
} ThermoData;
extern ThermoData s_thermo_data;
void window_thermostat_push(int device_index);
void window_thermostat_refresh(void);

// Image target routing: 0=camera window, 1=garage window
void wyze_set_image_target(int target);
int wyze_get_image_target(void);

// Reusable value picker
typedef void (*PickerCallback)(int index, void *context);
void window_picker_push(const char *title, const char **options, int count, PickerCallback callback, void *context);

TextLayer *setup_title_bar(Window *window, GRect bounds);

