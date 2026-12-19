import { PermissionsAndroid, Platform } from 'react-native';
import FieldLocation from 'field-reporting-location';
import type { LocationPlatform, PermissionAnswer } from './location';

async function requestAndroid(): Promise<PermissionAnswer> {
  const fine = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION;
  const coarse = PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION;
  if ((await PermissionsAndroid.check(fine)) || (await PermissionsAndroid.check(coarse))) {
    return 'granted';
  }
  const r = await PermissionsAndroid.requestMultiple([fine, coarse]);
  const values = [r[fine], r[coarse]];
  if (values.includes(PermissionsAndroid.RESULTS.GRANTED)) {
    return 'granted';
  }
  return values.includes(PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN) ? 'blocked' : 'denied';
}

async function requestIos(): Promise<PermissionAnswer> {
  const status = await FieldLocation.requestAuthorization();
  if (status === 'granted') {
    return 'granted';
  }
  return status === 'blocked' ? 'blocked' : 'denied';
}

export const nativeLocation: LocationPlatform = {
  requestPermission: () => (Platform.OS === 'android' ? requestAndroid() : requestIos()),
  isEnabled: () => FieldLocation.isLocationEnabled(),
  getCurrentPosition: timeoutMs => FieldLocation.getCurrentPosition(timeoutMs),
};
