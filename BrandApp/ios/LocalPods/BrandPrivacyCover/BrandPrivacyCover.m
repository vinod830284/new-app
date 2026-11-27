#import <React/RCTBridgeModule.h>
#import <UIKit/UIKit.h>

/**
 * While a sensitive screen is shown (JS reference-counts them via setSensitive) AND the screen is being
 * recorded, mirrored or AirPlayed, an opaque cover hides the app window. iOS has no API to block
 * screenshots; this is Apple's supported way to keep recordings free of personal data.
 * The cover is decorative for VoiceOver (accessibilityElementsHidden) and never blocks the app logic.
 */
@interface BrandPrivacyCover : NSObject <RCTBridgeModule>
@end

@implementation BrandPrivacyCover {
  BOOL _sensitive;
  UIView *_cover;
}

RCT_EXPORT_MODULE(BrandPrivacyCover);

+ (BOOL)requiresMainQueueSetup
{
  return YES;
}

- (dispatch_queue_t)methodQueue
{
  return dispatch_get_main_queue();
}

- (instancetype)init
{
  if (self = [super init]) {
    [[NSNotificationCenter defaultCenter] addObserver:self
                                             selector:@selector(update)
                                                 name:UIScreenCapturedDidChangeNotification
                                               object:nil];
  }
  return self;
}

- (void)dealloc
{
  [[NSNotificationCenter defaultCenter] removeObserver:self];
}

RCT_EXPORT_METHOD(setSensitive : (BOOL)sensitive)
{
  _sensitive = sensitive;
  [self update];
}

- (UIWindow *)keyWindow
{
  for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
    if (![scene isKindOfClass:[UIWindowScene class]]) continue;
    for (UIWindow *window in ((UIWindowScene *)scene).windows) {
      if (window.isKeyWindow) return window;
    }
  }
  return nil;
}

- (BOOL)isCaptured
{
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wdeprecated-declarations"
  return UIScreen.mainScreen.isCaptured;
#pragma clang diagnostic pop
}

- (void)update
{
  dispatch_async(dispatch_get_main_queue(), ^{
    BOOL show = self->_sensitive && [self isCaptured];
    if (show && self->_cover == nil) {
      UIWindow *window = [self keyWindow];
      if (window == nil) return;
      UIView *cover = [[UIView alloc] initWithFrame:window.bounds];
      cover.backgroundColor = UIColor.systemBackgroundColor;
      cover.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
      cover.accessibilityElementsHidden = YES;
      cover.accessibilityIdentifier = @"privacy-recording-cover";
      [window addSubview:cover];
      self->_cover = cover;
    } else if (!show && self->_cover != nil) {
      [self->_cover removeFromSuperview];
      self->_cover = nil;
    }
  });
}

@end
