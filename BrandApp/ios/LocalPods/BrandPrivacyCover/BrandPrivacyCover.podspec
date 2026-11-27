Pod::Spec.new do |s|
  s.name         = 'BrandPrivacyCover'
  s.version      = '1.0.0'
  s.summary      = 'Covers sensitive screens while the screen is recorded or mirrored (iOS).'
  s.homepage     = 'https://example.invalid/brandapp'
  s.license      = { :type => 'Proprietary' }
  s.author       = 'BrandApp'
  s.platform     = :ios, '15.1'
  s.source       = { :path => '.' }
  s.source_files = '*.{h,m}'
  s.dependency 'React-Core'
end
