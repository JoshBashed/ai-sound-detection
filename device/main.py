import json
import requests
import tensorflow as tf
import librosa
import numpy as np
import sounddevice as sd
import threading
import time
from collections import deque
import sys
import queue

LABELS = ["fire-alarm", "dog", "cat"]
SR = 16000
DURATION = 5.0
N_SAMPLES = int(SR * DURATION)
HOP = 512
N_MELS = 64
NUM_FRAMES = N_SAMPLES // HOP + 1
CONFIDENCE_THRESHOLD = 0.8
BLOCK_SIZE = 1024
CHANNELS = 1
MODEL_FILE = 'model.keras'

class Device:
    def __init__(self, device_id, device_key, api_url, interval, report_interval, audio_device_id):
        self.detected_data = set()
        self.device_id = device_id
        self.device_key = device_key
        self.api_url = api_url
        self.interval = interval
        self.report_interval = report_interval
        self.audio_device_id = audio_device_id

        print(f"Loading model from {MODEL_FILE}...")
        self.model = tf.keras.models.load_model(MODEL_FILE)
        print("Model loaded successfully!")

        self.audio_buffer = deque(maxlen=N_SAMPLES)
        self.is_listening = False
        self.audio_queue = queue.Queue()

    # Reporting
    def report_data(self, data):
        print(f"Reporting data: {data}")
        try:
            response = requests.post(
                f"{self.api_url}publishDeviceEvent",
                json={
                    "id": self.device_id,
                    "key": self.device_key,
                    "data": data
                }
            )
            if response.status_code != 200:
                print(f"Failed to report data: {response.status_code} - {response.text}")
                return False

            resp_json = response.json()
            if resp_json.get("status") != "ok":
                print(f"Error from server: {resp_json.get('error', {}).get('message', 'Unknown error')}")
                return False
            print("Data reported successfully")
            return True
        except Exception as e:
            print(f"Error reporting data: {e}")
            return False

    def report_detected_data(self):
        if not self.detected_data:
            return
        data_to_report = list(self.detected_data)
        self.detected_data.clear()
        self.report_data(data_to_report)

    def reporting_loop(self):
        while True:
            time.sleep(self.report_interval)
            self.report_detected_data()

    # Audio Processing
    def audio_to_mel_spectrogram(self, audio_data):
        if len(audio_data) < N_SAMPLES:
            audio_data = np.pad(audio_data, (0, N_SAMPLES - len(audio_data)))
        else:
            audio_data = audio_data[:N_SAMPLES]

        mel = librosa.feature.melspectrogram(
            y=audio_data,
            sr=SR,
            n_fft=1024,
            hop_length=HOP,
            n_mels=N_MELS,
            center=True
        )
        mel_db = librosa.power_to_db(mel, ref=np.max).astype(np.float32)
        return np.expand_dims(mel_db, axis=[0, -1])  # Shape: (1, 64, frames, 1)

    def audio_callback(self, indata, frames, time_info, status):
        if status:
            print(f"Audio stream status: {status}")
        self.audio_queue.put(indata.copy())

    def process_audio_queue(self):
        while self.is_listening:
            try:
                audio_data = self.audio_queue.get(timeout=0.1)
                if audio_data.ndim > 1:
                    audio_data = audio_data.flatten()
                self.audio_buffer.extend(audio_data)
            except queue.Empty:
                continue
            except Exception as e:
                print(f"Error processing audio queue: {e}")

    def predict_audio(self):
        if len(self.audio_buffer) < N_SAMPLES:
            return None, None
        audio_array = np.array(list(self.audio_buffer))
        mel_spec = self.audio_to_mel_spectrogram(audio_array)
        predictions = self.model.predict(mel_spec, verbose=0)[0]
        return predictions, LABELS

    def listening_loop(self):
        print("Starting real-time audio classification...")
        self.is_listening = True

        audio_thread = threading.Thread(target=self.process_audio_queue, daemon=True)
        audio_thread.start()

        try:
            with sd.InputStream(
                samplerate=SR,
                channels=CHANNELS,
                blocksize=BLOCK_SIZE,
                dtype=np.float32,
                device=self.audio_device_id,
                callback=self.audio_callback
            ):
                print("Audio stream started successfully!")
                while self.is_listening:
                    predictions, labels = self.predict_audio()
                    print(f"Predictions: {predictions}")  # Debugging line
                    if predictions is not None:
                        detected_now = [
                            label for label, conf in zip(labels, predictions)
                            if conf > CONFIDENCE_THRESHOLD
                        ]
                        if detected_now:
                            self.detected_data.update(detected_now)
                            print(f"Detected: {detected_now}")
                    time.sleep(self.interval)
        except Exception as e:
            print(f"Error during audio processing: {e}")
        finally:
            self.is_listening = False
            print("Stopped listening.")

    # Start Device
    def start(self):
        print("Device started")
        self.report_data([])

        reporting_thread = threading.Thread(target=self.reporting_loop, daemon=True)
        reporting_thread.start()

        self.listening_loop()


def main():
    print("Starting device...")
    with open('config.json') as f:
        config = json.load(f)

    deviceId = config.get("deviceId")
    deviceKey = config.get("deviceKey")
    interval = config.get("interval", 1.0)
    reportInterval = config.get("reportInterval", 20)
    apiUrl = config.get("apiUrl")
    audioDeviceId = config.get("audioDeviceId")

    if not deviceId or not deviceKey:
        print("Device ID and key must be set in config.json")
        return
    if not apiUrl:
        print("API URL must be set in config.json")
        return
    if not audioDeviceId:
        print("Audio device ID must be set in config.json")
        print(sd.query_devices())
        return

    device = Device(deviceId, deviceKey, apiUrl, interval, reportInterval, audioDeviceId)
    device.start()


if __name__ == "__main__":
    main()
