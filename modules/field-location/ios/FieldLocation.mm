#import "FieldLocation.h"

// One foreground location fix on request with Core Location. The app asks only for "while using the app" access,
// never "always", and never starts continuous updates: requestLocation delivers one fix and stops by itself.

@implementation FieldLocation {
    CLLocationManager *_manager;
    NSMutableArray<RCTPromiseResolveBlock> *_authResolvers;
    NSMutableArray<NSArray *> *_pendingFixes; // each item: @[resolve, reject]
    NSUInteger _requestId;
}

RCT_EXPORT_MODULE(FieldLocation)

- (instancetype)init
{
    if (self = [super init]) {
        _authResolvers = [NSMutableArray new];
        _pendingFixes = [NSMutableArray new];
    }
    return self;
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
    return std::make_shared<facebook::react::NativeFieldLocationSpecJSI>(params);
}

// Must be called on the main thread.
- (CLLocationManager *)manager
{
    if (_manager == nil) {
        _manager = [CLLocationManager new];
        _manager.delegate = self;
        _manager.desiredAccuracy = kCLLocationAccuracyBest;
    }
    return _manager;
}

- (NSString *)statusString:(CLAuthorizationStatus)status
{
    switch (status) {
        case kCLAuthorizationStatusAuthorizedAlways:
        case kCLAuthorizationStatusAuthorizedWhenInUse:
            return @"granted";
        case kCLAuthorizationStatusNotDetermined:
            return @"undetermined";
        default:
            // Denied or restricted: iOS does not ask again, only the Settings app can change it.
            return @"blocked";
    }
}

- (void)getAuthorizationStatus:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
    dispatch_async(dispatch_get_main_queue(), ^{
        resolve([self statusString:[self manager].authorizationStatus]);
    });
}

- (void)requestAuthorization:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
    dispatch_async(dispatch_get_main_queue(), ^{
        CLLocationManager *manager = [self manager];
        if (manager.authorizationStatus != kCLAuthorizationStatusNotDetermined) {
            resolve([self statusString:manager.authorizationStatus]);
            return;
        }
        [self->_authResolvers addObject:resolve];
        [manager requestWhenInUseAuthorization];
    });
}

- (void)isLocationEnabled:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
        resolve(@([CLLocationManager locationServicesEnabled]));
    });
}

- (void)getCurrentPosition:(double)timeoutMs resolve:(RCTPromiseResolveBlock)resolve reject:(RCTPromiseRejectBlock)reject
{
    dispatch_async(dispatch_get_main_queue(), ^{
        CLLocationManager *manager = [self manager];
        CLAuthorizationStatus status = manager.authorizationStatus;
        if (status != kCLAuthorizationStatusAuthorizedWhenInUse && status != kCLAuthorizationStatusAuthorizedAlways) {
            reject(@"permission_denied", @"Location access has not been allowed.", nil);
            return;
        }
        [self->_pendingFixes addObject:@[ resolve, reject ]];
        NSUInteger requestId = ++self->_requestId;
        [manager requestLocation];
        double delay = MAX(1000.0, timeoutMs) / 1000.0;
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(delay * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
            if (self->_requestId == requestId && self->_pendingFixes.count > 0) {
                [manager stopUpdatingLocation];
                [self rejectAll:@"timeout" message:@"No location fix within the time limit."];
            }
        });
    });
}

- (void)rejectAll:(NSString *)code message:(NSString *)message
{
    NSArray<NSArray *> *pending = [_pendingFixes copy];
    [_pendingFixes removeAllObjects];
    for (NSArray *callbacks in pending) {
        RCTPromiseRejectBlock reject = callbacks[1];
        reject(code, message, nil);
    }
}

#pragma mark - CLLocationManagerDelegate

- (void)locationManagerDidChangeAuthorization:(CLLocationManager *)manager
{
    if (manager.authorizationStatus == kCLAuthorizationStatusNotDetermined) {
        return;
    }
    NSString *status = [self statusString:manager.authorizationStatus];
    NSArray<RCTPromiseResolveBlock> *resolvers = [_authResolvers copy];
    [_authResolvers removeAllObjects];
    for (RCTPromiseResolveBlock resolve in resolvers) {
        resolve(status);
    }
}

- (void)locationManager:(CLLocationManager *)manager didUpdateLocations:(NSArray<CLLocation *> *)locations
{
    CLLocation *location = locations.lastObject;
    if (location == nil) {
        return;
    }
    NSDictionary *result = @{
        @"latitude" : @(location.coordinate.latitude),
        @"longitude" : @(location.coordinate.longitude),
        @"accuracy" : @(location.horizontalAccuracy),
        @"timestamp" : @(location.timestamp.timeIntervalSince1970 * 1000.0),
    };
    NSArray<NSArray *> *pending = [_pendingFixes copy];
    [_pendingFixes removeAllObjects];
    for (NSArray *callbacks in pending) {
        RCTPromiseResolveBlock resolve = callbacks[0];
        resolve(result);
    }
}

- (void)locationManager:(CLLocationManager *)manager didFailWithError:(NSError *)error
{
    if (error.code == kCLErrorDenied) {
        [self rejectAll:@"permission_denied" message:@"Location access has not been allowed."];
    } else {
        [self rejectAll:@"unavailable" message:@"The device could not determine its location."];
    }
}

@end
