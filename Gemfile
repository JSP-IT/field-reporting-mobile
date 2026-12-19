source 'https://rubygems.org'

# You may use http://rbenv.org/ or https://rvm.io/ to install and use this version
# Active Support 7.2 needs Ruby 3.1 or later.
ruby ">= 3.1.0"

# Exclude problematic versions of cocoapods and activesupport that causes build failures.
gem 'cocoapods', '>= 1.13', '!= 1.15.0', '!= 1.15.1'
# 7.2.3.1 fixes the number helper and SafeBuffer#% advisories. CocoaPods (cocoapods-core) still requires
# Active Support below 8, so the 8.x releases cannot be used until CocoaPods allows them.
gem 'activesupport', '>= 7.2.3.1'
gem 'xcodeproj', '< 1.26.0'
# 1.3.7 fixes the AtomicReference and ReadWriteLock advisories. The React Native template capped this below 1.3.4
# only for Active Support older than 7.1.
gem 'concurrent-ruby', '>= 1.3.7'

# Ruby 3.4.0 has removed some libraries from the standard library.
gem 'bigdecimal'
gem 'logger'
gem 'benchmark'
gem 'mutex_m'
gem 'nkf'
