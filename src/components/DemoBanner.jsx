import { Banner } from '@astryxdesign/core/Banner'

// Permanent on every screen: nothing here is real, and no call here is a real phone call.
export default function DemoBanner() {
  return (
    <Banner
      container="section"
      status="warning"
      title="Demo: synthetic data"
      description="Fake grievances and officials. Calls are simulated in the browser, not on a phone network. Clock fixed at 26 Nov 2026, 10:15."
    />
  )
}
