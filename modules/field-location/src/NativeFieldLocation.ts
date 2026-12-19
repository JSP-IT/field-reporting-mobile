import { TurboModuleRegistry, type TurboModule } from 'react-native';

export interface Spec extends TurboModule {
  /** "granted", "denied" (may be asked again), "blocked" (only the system settings can change it) or "undetermined". */
  getAuthorizationStatus(): Promise<string>;
  /** iOS: asks for "while using the app" access when it has not been asked yet. Android: returns the status. */
  requestAuthorization(): Promise<string>;
  /** Whether the device's location services are switched on. */
  isLocationEnabled(): Promise<boolean>;
  /**
   * One location fix, in the foreground. Rejects with the code "permission_denied", "unavailable" (location services
   * off or no fix) or "timeout".
   */
  getCurrentPosition(timeoutMs: number): Promise<{
    latitude: number;
    longitude: number;
    accuracy: number;
    timestamp: number;
  }>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('FieldLocation');
