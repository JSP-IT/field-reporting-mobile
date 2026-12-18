require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

Pod::Spec.new do |s|
  s.name         = "field-reporting-location"
  s.version      = package["version"]
  s.summary      = package["description"]
  s.homepage     = "https://github.com/JSP-IT/field-reporting-mobile"
  s.license      = "MIT"
  s.authors      = "JSP-IT"

  s.platforms    = { :ios => min_ios_version_supported }
  s.source       = { :git => "https://github.com/JSP-IT/field-reporting-mobile.git", :tag => "v#{s.version}" }

  s.source_files = "ios/**/*.{h,m,mm}"
  s.private_header_files = "ios/**/*.h"
  s.frameworks   = "CoreLocation"

  install_modules_dependencies(s)
end
