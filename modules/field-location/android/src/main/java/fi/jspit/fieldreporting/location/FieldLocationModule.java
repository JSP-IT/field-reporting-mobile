package fi.jspit.fieldreporting.location;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.location.LocationRequest;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.module.annotations.ReactModule;

import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Consumer;

/**
 * One foreground location fix on request, with the platform's LocationManager (no Google Play services). The app
 * asks for the permission itself (PermissionsAndroid) right before calling getCurrentPosition. Nothing runs in the
 * background and nothing is kept: a request ends with one fix, an error or the timeout.
 */
@ReactModule(name = FieldLocationModule.NAME)
public class FieldLocationModule extends NativeFieldLocationSpec {
    public static final String NAME = "FieldLocation";

    /** A last known fix younger than this is used when a fresh fix does not arrive in time. */
    private static final long MAX_LAST_KNOWN_AGE_MS = 2 * 60 * 1000;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    public FieldLocationModule(ReactApplicationContext reactContext) {
        super(reactContext);
    }

    @Override
    public String getName() {
        return NAME;
    }

    private boolean hasFine() {
        return getReactApplicationContext().checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)
            == PackageManager.PERMISSION_GRANTED;
    }

    private boolean hasCoarse() {
        return getReactApplicationContext().checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
            == PackageManager.PERMISSION_GRANTED;
    }

    private LocationManager locationManager() {
        return (LocationManager) getReactApplicationContext().getSystemService(Context.LOCATION_SERVICE);
    }

    @Override
    public void getAuthorizationStatus(Promise promise) {
        promise.resolve(hasFine() || hasCoarse() ? "granted" : "denied");
    }

    @Override
    public void requestAuthorization(Promise promise) {
        // On Android the permission is requested from JavaScript with PermissionsAndroid.
        getAuthorizationStatus(promise);
    }

    @Override
    public void isLocationEnabled(Promise promise) {
        LocationManager manager = locationManager();
        if (manager == null) {
            promise.resolve(false);
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            promise.resolve(manager.isLocationEnabled());
        } else {
            promise.resolve(manager.isProviderEnabled(LocationManager.GPS_PROVIDER)
                || manager.isProviderEnabled(LocationManager.NETWORK_PROVIDER));
        }
    }

    /** The best enabled provider the granted permission allows: fused, then GPS, then network. */
    private String pickProvider(LocationManager manager, boolean fine) {
        List<String> enabled = manager.getProviders(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && enabled.contains(LocationManager.FUSED_PROVIDER)) {
            return LocationManager.FUSED_PROVIDER;
        }
        if (fine && enabled.contains(LocationManager.GPS_PROVIDER)) {
            return LocationManager.GPS_PROVIDER;
        }
        if (enabled.contains(LocationManager.NETWORK_PROVIDER)) {
            return LocationManager.NETWORK_PROVIDER;
        }
        return null;
    }

    private static WritableMap toMap(Location location) {
        WritableMap map = Arguments.createMap();
        map.putDouble("latitude", location.getLatitude());
        map.putDouble("longitude", location.getLongitude());
        map.putDouble("accuracy", location.hasAccuracy() ? location.getAccuracy() : -1);
        map.putDouble("timestamp", location.getTime());
        return map;
    }

    private Location recentLastKnown(LocationManager manager) {
        Location best = null;
        try {
            for (String provider : manager.getProviders(true)) {
                Location candidate = manager.getLastKnownLocation(provider);
                if (candidate == null) continue;
                long ageMs = (SystemClock.elapsedRealtimeNanos() - candidate.getElapsedRealtimeNanos()) / 1_000_000;
                if (ageMs > MAX_LAST_KNOWN_AGE_MS) continue;
                if (best == null || candidate.getAccuracy() < best.getAccuracy()) best = candidate;
            }
        } catch (SecurityException e) {
            return null;
        }
        return best;
    }

    @Override
    @SuppressWarnings({"deprecation", "MissingPermission"})
    public void getCurrentPosition(double timeoutMs, Promise promise) {
        boolean fine = hasFine();
        if (!fine && !hasCoarse()) {
            promise.reject("permission_denied", "Location permission has not been granted.");
            return;
        }
        LocationManager manager = locationManager();
        String provider = manager == null ? null : pickProvider(manager, fine);
        if (provider == null) {
            promise.reject("unavailable", "Location services are switched off.");
            return;
        }

        AtomicBoolean done = new AtomicBoolean(false);
        CancellationSignal cancel = new CancellationSignal();
        LocationListener[] legacyListener = new LocationListener[1];

        Runnable timeout = () -> {
            if (!done.compareAndSet(false, true)) return;
            cancel.cancel();
            if (legacyListener[0] != null) manager.removeUpdates(legacyListener[0]);
            Location fallback = recentLastKnown(manager);
            if (fallback != null) {
                promise.resolve(toMap(fallback));
            } else {
                promise.reject("timeout", "No location fix within the time limit.");
            }
        };

        mainHandler.post(() -> {
            try {
                Consumer<Location> onLocation = location -> {
                    if (!done.compareAndSet(false, true)) return;
                    mainHandler.removeCallbacks(timeout);
                    if (location != null) {
                        promise.resolve(toMap(location));
                    } else {
                        promise.reject("unavailable", "The device could not determine its location.");
                    }
                };
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    // Ask for high accuracy with the precise permission: the default (balanced) request of the fused
                    // provider may use only Wi-Fi and cell towers, which are often missing on a site.
                    LocationRequest request = new LocationRequest.Builder(0)
                        .setQuality(fine ? LocationRequest.QUALITY_HIGH_ACCURACY : LocationRequest.QUALITY_BALANCED_POWER_ACCURACY)
                        .setDurationMillis((long) Math.max(1000, timeoutMs))
                        .build();
                    manager.getCurrentLocation(provider, request, cancel, getReactApplicationContext().getMainExecutor(), onLocation);
                } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    manager.getCurrentLocation(provider, cancel, getReactApplicationContext().getMainExecutor(), onLocation);
                } else {
                    legacyListener[0] = new LocationListener() {
                        @Override
                        public void onLocationChanged(Location location) {
                            if (!done.compareAndSet(false, true)) return;
                            mainHandler.removeCallbacks(timeout);
                            manager.removeUpdates(this);
                            promise.resolve(toMap(location));
                        }

                        @Override
                        public void onStatusChanged(String p, int status, Bundle extras) {
                        }

                        @Override
                        public void onProviderEnabled(String p) {
                        }

                        @Override
                        public void onProviderDisabled(String p) {
                        }
                    };
                    manager.requestSingleUpdate(provider, legacyListener[0], Looper.getMainLooper());
                }
                mainHandler.postDelayed(timeout, (long) Math.max(1000, timeoutMs));
            } catch (SecurityException e) {
                if (done.compareAndSet(false, true)) {
                    promise.reject("permission_denied", "Location permission has not been granted.", e);
                }
            } catch (IllegalArgumentException e) {
                if (done.compareAndSet(false, true)) {
                    promise.reject("unavailable", "The location provider is not available.", e);
                }
            }
        });
    }
}
