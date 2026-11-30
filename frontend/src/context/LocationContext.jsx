import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { reverseGeocodeLocation, findCentroidByCityOrDistrict } from '../utils/locationService';

export const LocationContext = createContext(null);

const CACHED_LOCATION_KEY = '@arovia_current_location';
const MANUAL_CITY_KEY = '@arovia_manual_city';
const LOCATION_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export function LocationProvider({ children }) {
  const [coords, setCoords] = useState(null);
  const [locationDetails, setLocationDetails] = useState(null);
  const [loading, setLoading] = useState(false);
  const [cacheHydrated, setCacheHydrated] = useState(false);
  const [error, setError] = useState(null);
  const [gpsAccuracy, setGpsAccuracy] = useState(null);
  const [isGPSLocked, setIsGPSLocked] = useState(false);
  const [permissionStatus, setPermissionStatus] = useState(null);

  // Initialize on app start: hydrate cached location instantly, then refresh GPS in background
  useEffect(() => {
    loadCachedOrInit();
  }, []);

  const loadCachedOrInit = async () => {
    let hasFreshCache = false;
    try {
      // 1. Hydrate cached location or manual city in a single AsyncStorage batch
      const entries = await AsyncStorage.multiGet([CACHED_LOCATION_KEY, MANUAL_CITY_KEY]);
      const cachedRaw = entries[0]?.[1];
      const manualRaw = entries[1]?.[1];

      if (cachedRaw) {
        try {
          const parsedCache = JSON.parse(cachedRaw);
          if (parsedCache?.coords?.latitude && parsedCache?.coords?.longitude) {
            setCoords(parsedCache.coords);
            if (parsedCache.details) {
              setLocationDetails(parsedCache.details);
            }
            if (parsedCache.coords.accuracy) {
              setGpsAccuracy(parsedCache.coords.accuracy);
            }
            setIsGPSLocked(true);
            const age = Date.now() - (parsedCache.coords.timestamp || 0);
            if (age >= 0 && age < LOCATION_CACHE_TTL_MS) {
              hasFreshCache = true;
            }
          }
        } catch (_) {}
      } else if (manualRaw) {
        try {
          const parsed = JSON.parse(manualRaw);
          if (parsed && parsed.city) {
            setLocationDetails(parsed);
            if (parsed.latitude && parsed.longitude) {
              setCoords({
                latitude: parsed.latitude,
                longitude: parsed.longitude,
                accuracy: null,
              });
            }
          }
        } catch (_) {
          setLocationDetails({
            city: manualRaw,
            district: 'Gujarat',
            state: 'Gujarat',
            displayName: `${manualRaw}, Gujarat`,
          });
        }
      }
    } catch (e) {
      console.warn('Location cache hydration notice:', e.message);
    } finally {
      setCacheHydrated(true);
    }

    // 2. Check permission & refresh live GPS asynchronously in background without blocking UI
    try {
      const { status } = await Location.getForegroundPermissionsAsync();
      setPermissionStatus(status);

      if (status === 'granted' && !hasFreshCache) {
        // Fast OS last-known position check before satellite lock
        const lastKnown = await Location.getLastKnownPositionAsync().catch(() => null);
        if (lastKnown?.coords) {
          setCoords((prev) =>
            prev || {
              latitude: lastKnown.coords.latitude,
              longitude: lastKnown.coords.longitude,
              accuracy: lastKnown.coords.accuracy ? Math.round(lastKnown.coords.accuracy) : null,
              timestamp: lastKnown.timestamp || Date.now(),
            }
          );
        }
        // Trigger background high-accuracy GPS refresh without awaiting on startup
        refreshLocation(false);
      }
    } catch (e) {
      console.warn('Location initialization notice:', e.message);
    }
  };

  /**
   * Refresh device GPS location with high precision and error recovery
   * @param {boolean} promptUser - whether to prompt for permission if not granted
   */
  const refreshLocation = useCallback(async (promptUser = true) => {
    setLoading(true);
    setError(null);

    try {
      // 1. Verify device location services (GPS hardware switch)
      const isServiceEnabled = await Location.hasServicesEnabledAsync();
      if (!isServiceEnabled) {
        setError('Device GPS is turned off. Please turn on Location services in your settings.');
        setLoading(false);
        return null;
      }

      // 2. Check / Request Permissions
      let { status } = await Location.getForegroundPermissionsAsync();
      if (status !== 'granted') {
        if (promptUser) {
          const req = await Location.requestForegroundPermissionsAsync();
          status = req.status;
        }
      }
      setPermissionStatus(status);

      if (status !== 'granted') {
        setError('Location permission denied. Please grant permission or choose your city manually.');
        setLoading(false);
        return null;
      }

      // 3. Acquire GPS Coordinates with satellite lock + timeout recovery
      let position = null;
      try {
        position = await Promise.race([
          Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Highest,
          }),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error('Satellite GPS lock timed out')), 8000)
          ),
        ]);
      } catch (timeoutErr) {
        // Fallback to High accuracy (cellular/WiFi aided GPS lock)
        position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.High,
        });
      }

      if (!position?.coords) {
        throw new Error('Device GPS returned empty coordinates.');
      }

      let { latitude, longitude, accuracy } = position.coords;
      let accMeters = typeof accuracy === 'number' ? Math.round(accuracy) : null;

      // 4. Accuracy Check: If accuracy is poor (>500m), retry once to refine satellite fix
      if (accMeters && accMeters > 500) {
        try {
          const refined = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.High,
          });
          if (refined?.coords) {
            latitude = refined.coords.latitude;
            longitude = refined.coords.longitude;
            accMeters = typeof refined.coords.accuracy === 'number' ? Math.round(refined.coords.accuracy) : accMeters;
          }
        } catch (_) {}
      }

      const activeCoords = {
        latitude,
        longitude,
        accuracy: accMeters,
        timestamp: position.timestamp || Date.now(),
      };

      setCoords(activeCoords);
      setGpsAccuracy(accMeters);
      setIsGPSLocked(true);

      // 5. Accurate Reverse Geocoding
      const resolved = await reverseGeocodeLocation(latitude, longitude);

      setLocationDetails(resolved);
      setError(null);

      // 6. Cache latest verified location
      await AsyncStorage.setItem(
        CACHED_LOCATION_KEY,
        JSON.stringify({ coords: activeCoords, details: resolved })
      );
      await AsyncStorage.setItem(MANUAL_CITY_KEY, resolved.city);

      setLoading(false);
      return { coords: activeCoords, details: resolved };
    } catch (err) {
      console.warn('GPS acquisition error:', err.message);
      setError('Unable to acquire satellite GPS fix. Please verify device GPS or select manually.');
      setLoading(false);
      return null;
    }
  }, []);

  /**
   * Set a manual location as fallback if user prefers or GPS is unavailable
   */
  const setManualLocation = useCallback(async (cityName, districtName = 'Gujarat', explicitCoords = null) => {
    let finalCoords = explicitCoords;

    if (!finalCoords && cityName) {
      try {
        const geo = await Location.geocodeAsync(`${cityName}, Gujarat, India`);
        if (geo && geo[0]) {
          finalCoords = {
            latitude: geo[0].latitude,
            longitude: geo[0].longitude,
            accuracy: null,
          };
        }
      } catch (e) {
        console.warn('Geocoding manual city note:', e.message);
      }
    }

    if (!finalCoords && (cityName || districtName)) {
      const matched = findCentroidByCityOrDistrict(cityName, districtName);
      if (matched) {
        finalCoords = { latitude: matched.lat, longitude: matched.lon, accuracy: null };
      }
    }

    const resolvedDistrict = districtName || findCentroidByCityOrDistrict(cityName, '')?.name || 'Gujarat';
    const cleanCity = typeof cityName === 'string' && cityName.includes(',') ? cityName.split(',')[0].trim() : cityName;

    const details = {
      city: cleanCity,
      district: resolvedDistrict,
      state: 'Gujarat',
      taluka: cleanCity,
      villageArea: '',
      postalCode: '',
      country: 'India',
      displayName: `${cleanCity}, ${resolvedDistrict}, Gujarat`,
      formattedAddress: `${cleanCity}, ${resolvedDistrict}, Gujarat`,
      latitude: finalCoords?.latitude || null,
      longitude: finalCoords?.longitude || null,
    };

    setLocationDetails(details);
    if (finalCoords) {
      setCoords(finalCoords);
    }
    setGpsAccuracy(null);
    setIsGPSLocked(false);
    setError(null);

    await AsyncStorage.setItem(MANUAL_CITY_KEY, JSON.stringify(details));
    return { coords: finalCoords, details };
  }, []);

  return (
    <LocationContext.Provider
      value={{
        coords,
        locationDetails,
        loading,
        cacheHydrated,
        error,
        gpsAccuracy,
        isGPSLocked,
        permissionStatus,
        refreshLocation,
        setManualLocation,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
}

export function useLocation() {
  const context = useContext(LocationContext);
  if (!context) {
    throw new Error('useLocation must be used within a LocationProvider');
  }
  return context;
}
