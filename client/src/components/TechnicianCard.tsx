import { ArrowUpRight, MapPin, Phone, Star } from "lucide-react";
import { Link } from "react-router-dom";
import type { TechnicianResult } from "../lib/api";

export function TechnicianCard({ technician }: { technician: TechnicianResult }) {
  return (
    <article className="technician-row">
      <div className="technician-initials" aria-hidden="true">
        {technician.businessName.slice(0, 1).toUpperCase()}
      </div>
      <div className="technician-main">
        <div className="technician-row-title">
          <h3><Link to={`/technicians/${technician.id}`}>{technician.businessName}</Link></h3>
          <span className="service-index">LISTING</span>
        </div>
        <p className="technician-summary">{technician.description}</p>
        <div className="technician-facts">
          <span>{technician.experienceYears} years' experience</span>
          <span className="fact-with-icon">
            <Star size={14} aria-hidden="true" />
            {technician.rating === null ? "No reviews yet" : `${technician.rating} · ${technician.reviewCount} ${technician.reviewCount === 1 ? "review" : "reviews"}`}
          </span>
          {technician.distanceKm !== null && (
            <span className="fact-with-icon"><MapPin size={14} aria-hidden="true" /> About {technician.distanceKm} km</span>
          )}
          {technician.hasAvailabilitySchedule && <span>Weekly hours listed</span>}
        </div>
        <div className="service-tags">
          {technician.services.map((service) => (
            <span key={service.id}>{service.name}</span>
          ))}
        </div>
        <div className="technician-location">{technician.serviceLocalities.join(" · ")}</div>
      </div>
      <div className="technician-actions">
        <Link className="button button-outline" to={`/technicians/${technician.id}`}>
          View profile <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
        {technician.publicPhone && (
          <a className="button button-text" href={`tel:${technician.publicPhone}`}>
            <Phone size={15} aria-hidden="true" /> Call
          </a>
        )}
      </div>
    </article>
  );
}
