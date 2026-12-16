import type { MetadataRoute } from "next";

/** فقط صفحات عمومی ایندکس شوند؛ مسیرهای خصوصی/API/مدیریت نه */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: ["/", "/search", "/groups", "/about", "/rules", "/privacy", "/faq"], disallow: ["/api/", "/admin", "/dashboard", "/profile", "/messages", "/notifications", "/requests", "/rides/mine", "/rides/new", "/vehicles", "/verification", "/onboarding", "/auth", "/offline", "/design-system", "/drivers", "/s/"] }],
  };
}
