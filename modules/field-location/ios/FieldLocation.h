#import <React/RCTBridgeModule.h>
#import <FieldLocationSpec/FieldLocationSpec.h>
#import <CoreLocation/CoreLocation.h>

@interface FieldLocation : NSObject <NativeFieldLocationSpec, CLLocationManagerDelegate>

@end
