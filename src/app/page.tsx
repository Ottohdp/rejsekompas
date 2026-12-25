import HomePage from "@/app/pageClient";
import { isApishPilotEnabled } from "@/lib/apish/server";

export default function Home() {
  return <HomePage apishPilotEnabled={isApishPilotEnabled()} />;
}
